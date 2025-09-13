import { createRoot } from "react-dom/client";
import MaastokarttaApp from "./MaastokarttaApp";

document.addEventListener("DOMContentLoaded", () => {
  const container = document.getElementById("map");
  if (container) {
    createRoot(container).render(<MaastokarttaApp />);
  }
});
