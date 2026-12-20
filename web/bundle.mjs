import fs from "node:fs";
import path from "node:path";
const file = "dist/index.html";
const raw = fs.readFileSync(file, "utf8");
const asset = (name) => fs.readFileSync(path.join("dist", name), "utf8");
let html = raw.replace(
  /<link [^>]*href="([^"]+\.css)"[^>]*>/g,
  (_, f) => "<style>" + asset(f) + "</style>",
);
html = html.replace(
  /<script [^>]*src="([^"]+\.js)"[^>]*><\/script>/g,
  (_, f) =>
    '<script type="module">' +
    asset(f).replaceAll("</script", "<\\/script") +
    "</script>",
);
if (html.includes('src="/assets/')) throw Error("External entry");
fs.writeFileSync(file, html);
fs.rmSync("dist/assets", { recursive: true, force: true });
const licenses = [
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "fflate",
  "@fontsource-variable/inter",
]
  .map(
    (name) =>
      name +
      "\n" +
      fs.readFileSync("node_modules/" + name + "/LICENSE", "utf8"),
  )
  .join("\n\n");
fs.appendFileSync(
  file,
  "\n<!-- Third-party licenses\n" +
    licenses.replaceAll("-->", "-- >") +
    "\n-->",
);
