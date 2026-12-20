import {createCampusAssetWorker} from "./serve.mjs";
import large from "./toefl-campus-1536.webp";
import small from "./toefl-campus-640.webp";
import poster420b64 from "./intensive-announcement-420.webp.b64";
import poster840b64 from "./intensive-announcement-840.webp.b64";
const dec=s=>Uint8Array.from(atob(s.trim()),c=>c.charCodeAt(0));
export default createCampusAssetWorker({
 "/assets/campus/toefl-campus-1536.webp":large,
 "/assets/campus/toefl-campus-640.webp":small,
 "/assets/campus/intensive-announcement-420.webp":dec(poster420b64),
 "/assets/campus/intensive-announcement-840.webp":dec(poster840b64)
});
