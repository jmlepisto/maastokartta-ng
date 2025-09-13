use std::env;
use std::sync::OnceLock;
use std::time::Duration;

use actix_cors::Cors;
use actix_web::middleware::Logger;
use actix_web::{get, web, App, HttpResponse, HttpServer, Responder};
use bytes::Bytes;
use dotenv::dotenv;
use env_logger::Env;
use moka::sync::Cache;
use reqwest::Client;

static NLS_API_KEY: OnceLock<String> = OnceLock::new();
static TILE_CACHE: OnceLock<Cache<TileCoords, CachedTile>> = OnceLock::new();
static HTTP_CLIENT: OnceLock<Client> = OnceLock::new();

fn init_nls_api_key() -> &'static str {
    NLS_API_KEY.get_or_init(|| env::var("NLS_API_KEY").expect("NLS_API_KEY must be set"))
}

fn init_cache() -> &'static Cache<TileCoords, CachedTile> {
    TILE_CACHE.get_or_init(|| {
        Cache::builder()
            .weigher(|_key: &TileCoords, value: &CachedTile| value.data.len() as u32)
            .max_capacity(1 * 1024 * 1024 * 1024) // 1 GB
            .time_to_live(Duration::from_secs(60 * 60 * 24))
            .build()
    })
}

fn init_http_client() -> &'static Client {
    HTTP_CLIENT.get_or_init(|| {
        Client::builder()
            .user_agent("Actix-Web-Tile-Proxy/1.0")
            .pool_idle_timeout(Duration::from_secs(90))
            .pool_max_idle_per_host(100)
            .tcp_nodelay(true)
            .http1_title_case_headers()
            .build()
            .expect("Failed to create HTTP client")
    })
}

/// Vector tile in our internal cache
#[derive(Clone, Debug)]
struct CachedTile {
    data: Bytes,
}

/// Tile coordinates
#[derive(Clone, Copy, Debug, Hash, PartialEq, Eq)]
struct TileCoords {
    x: u32,
    y: u32,
    z: u32,
}

impl TileCoords {
    fn to_upstream_url(&self) -> String {
        format!(
        "https://avoin-karttakuva.maanmittauslaitos.fi/vectortiles/taustakartta/wmts/1.0.0/taustakartta/default/v21/WGS84_Pseudo-Mercator/{}/{}/{}.pbf?api-key={}",
        self.z,
        self.x,
        self.y,
        init_nls_api_key()
        )
    }
}

impl From<web::Path<(u32, u32, u32)>> for TileCoords {
    fn from(value: web::Path<(u32, u32, u32)>) -> Self {
        let (z, x, y) = value.into_inner();
        Self { x, y, z }
    }
}

/// Build a tile response from [`CachedTile`]
fn tile_response(tile: &CachedTile) -> HttpResponse {
    let mut builder = HttpResponse::Ok();
    builder
        .content_type("application/x-protobuf")
        .insert_header(("Cache-Control", "public, max-age=86400, immutable"))
        .insert_header(("Vary", "Accept-Encoding"));

    builder.body(tile.data.clone())
}

/// Try to fetch a tile from our local cache
fn try_cached_response(tile: TileCoords) -> Option<HttpResponse> {
    let cache = init_cache();

    // Return cached tile if available
    if let Some(cached) = cache.get(&tile) {
        return tile_response(&cached).into();
    }
    None
}

/// Fetch a tile from upstream
async fn upstream_response(tile: TileCoords) -> HttpResponse {
    let cache = init_cache();
    let client = init_http_client();
    let url = tile.to_upstream_url();
    let resp = match client
        .get(url)
        .header("Accept", "application/x-protobuf")
        .header("Accept-Encoding", "gzip, br, deflate")
        .send()
        .await
    {
        Ok(r) => r,
        Err(e) => {
            log::error!("Upstream request error: {:?}", e);
            return HttpResponse::InternalServerError().body("Failed to fetch tile");
        }
    };

    if !resp.status().is_success() {
        log::warn!("Failed to fetch tile, status: {}", resp.status());
        return HttpResponse::InternalServerError().body("Failed to fetch tile");
    }

    let bytes = match resp.bytes().await {
        Ok(b) => b,
        Err(e) => {
            log::error!("Failed reading tile: {:?}", e);
            return HttpResponse::InternalServerError().body("Failed to fetch tile");
        }
    };

    let cache_tile = CachedTile {
        data: bytes.clone(),
    };
    cache.insert(tile, cache_tile.clone());
    tile_response(&cache_tile)
}

#[get("/tiles/{z}/{x}/{y}.pbf")]
async fn tile_handler(path: web::Path<(u32, u32, u32)>) -> impl Responder {
    let tile = path.into();

    // Respond from cache (if possible) or fetch tiles from upstream
    if let Some(cached_response) = try_cached_response(tile) {
        cached_response
    } else {
        upstream_response(tile).await
    }
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenv().ok();
    env_logger::Builder::from_env(Env::default().default_filter_or("info")).init();

    // Fetch config from env
    let frontend_origin =
        env::var("FRONTEND_ORIGIN").unwrap_or_else(|_| "http://localhost:5173".to_string());
    let host = env::var("HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
    let port: u16 = env::var("PORT")
        .unwrap_or_else(|_| "8080".to_string())
        .parse()
        .expect("PORT must be a number");

    log::info!("Starting vector tile proxy at http://{}:{}", host, port);

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin(&frontend_origin)
            .allowed_methods(vec!["GET"])
            .allowed_headers(vec!["Content-Type"])
            .max_age(3600);

        App::new()
            .wrap(Logger::default())
            .wrap(cors)
            .service(tile_handler)
    })
    .bind((host.as_str(), port))?
    .run()
    .await
}
