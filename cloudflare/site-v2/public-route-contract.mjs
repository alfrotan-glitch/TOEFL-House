// Shared exact current release inventory for build and verification; historical fixtures remain explicit.
export const PUBLIC_ROOTS=["/","/admissions/","/guides/","/faculty/","/students/","/programs/","/about/","/contact/","/fees/","/timetable/","/placement-test/"];
export const PUBLIC_COURSES=["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training","online-individual-zoom"];
export const PUBLIC_GUIDES=["english-courses-kabul","intensive-english-course","toefl-ibt-2026","speaking-practice","why-learners-cannot-speak-english","grammar-before-speaking","how-long-to-speak-english-fluently","english-for-beginners","learn-english-online","daily-english-study-plan","english-grammar-practice","english-vocabulary-practice","english-pronunciation-practice","academic-reading-writing","english-listening-practice","english-job-interview","everyday-english-conversation","got-it-series","active-skills-for-reading","longman-academic-writing","contemporary-topics"];
export const PUBLIC_FACULTY=["mohammad-zia-jubran-arifi","hussaindad-ahmadi"];
export const PUBLIC_PATHS=["","/fa","/ps"].flatMap(prefix=>[...PUBLIC_ROOTS,...PUBLIC_COURSES.map(id=>"/courses/"+id+"/"),...PUBLIC_GUIDES.map(id=>"/guides/"+id+"/"),...PUBLIC_FACULTY.map(id=>"/faculty/"+id+"/")].map(path=>prefix+path));
export const PUBLIC_COUNT=PUBLIC_PATHS.length;
