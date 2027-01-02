//javascript/controllers/index.mjs
import { Framework } from "../core/framework.mjs";
import ProductController from "./product_controller.mjs";

const app = new Framework();

document.addEventListener("DOMContentLoaded", () => {
    app.register("product", ProductController);
    app.start();
});