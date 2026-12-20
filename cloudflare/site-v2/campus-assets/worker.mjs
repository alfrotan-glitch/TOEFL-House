import {createCampusAssetWorker} from "./serve.mjs";
import large from "./toefl-campus-1536.webp";
import small from "./toefl-campus-640.webp";
import poster540b64 from "./intensive-announcement-540.webp.b64";
import poster1080b64 from "./intensive-announcement-1080.webp.b64";
const dec=s=>Uint8Array.from(atob(s.trim()),c=>c.charCodeAt(0));
export default createCampusAssetWorker({
 "/assets/campus/toefl-campus-1536.webp":large,
 "/assets/campus/toefl-campus-640.webp":small,
 "/assets/campus/intensive-announcement-540.webp":dec(poster540b64),
 "/assets/campus/intensive-announcement-1080.webp":dec(poster1080b64)
});
