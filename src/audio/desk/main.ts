import { openDesk } from "./desk.js";
const root = document.getElementById("desk")!;
openDesk(root).then((desk) => Object.assign(window, { desk }), (e: Error) => { document.getElementById("load")!.textContent = `The desk could not start. ${e.message}`; });
// Without this, an edit to any audio file would make the dev server reload every page it serves, the lab included.
if (import.meta.hot) import.meta.hot.accept("./desk.js", () => location.reload());
