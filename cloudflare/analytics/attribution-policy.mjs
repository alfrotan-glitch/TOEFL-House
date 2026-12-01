/* Coarse, fixed categories only. A syntactically valid slug is not proof that
 * a value is anonymous or approved for storage. Unknown values are grouped as
 * "other"; adding campaigns requires privacy and operational review. */
export const ATTRIBUTION_POLICY=Object.freeze({
 sources:Object.freeze(["website","facebook","instagram","google","other"]),
 campaigns:Object.freeze(["organic_site","site_cta","qaws_1405_semester","other"]),
 courses:Object.freeze(["all","other","general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training","online-individual-zoom"])
});
export function attributionCategory(value,allowed,fallback){
 if(typeof value!=="string"||!value)return fallback;
 return allowed.includes(value)?value:"other";
}
