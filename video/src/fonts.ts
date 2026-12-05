import { loadFont } from "@remotion/fonts";
import { continueRender, delayRender, staticFile } from "remotion";

const handle = delayRender("fonts");
Promise.all([
  loadFont({ family: "LilitaOne", url: staticFile("fonts/LilitaOne.woff2"), weight: "400" }),
  loadFont({ family: "Nunito", url: staticFile("fonts/Nunito-600.woff2"), weight: "600" }),
  loadFont({ family: "Nunito", url: staticFile("fonts/Nunito-800.woff2"), weight: "800" }),
]).then(() => continueRender(handle), () => continueRender(handle));
