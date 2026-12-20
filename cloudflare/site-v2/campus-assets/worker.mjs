import {createCampusAssetWorker} from "./serve.mjs";
import large from "./toefl-campus-1536.webp";
import small from "./toefl-campus-640.webp";
import poster540 from "./intensive-announcement-540.webp";
import poster1080 from "./intensive-announcement-1080.webp";
export default createCampusAssetWorker({
 "/assets/campus/toefl-campus-1536.webp":large,
 "/assets/campus/toefl-campus-640.webp":small,
 "/assets/campus/intensive-announcement-540.webp":poster540,
 "/assets/campus/intensive-announcement-1080.webp":poster1080
});
