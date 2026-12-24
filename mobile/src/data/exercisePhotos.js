// Each pair shows the two positions published by Free Exercise DB.
const pair = (exercise) => [0, 1].map((pose) =>
  "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/" +
  exercise + "/" + pose + ".jpg"
);

export const exercisePhotos = {
  1: pair("Pullups"),
  2: pair("Dumbbell_Bench_Press"),
  3: pair("One-Arm_Dumbbell_Row"),
  4: pair("Dumbbell_Shoulder_Press"),
  5: pair("Band_Pull_Apart"),
  6: pair("Pushups"),
  7: ["https://images.squarespace-cdn.com/content/v1/623070fe0fe8996f057b8716/542a8c0e-24a6-4fe0-81ef-5df778dbd5da/community%2Bsquares%2B%2815%29.jpg?format=1500w"],
  8: ["https://media.self.com/photos/639a2f5057b2a3a35bbcc16b/4%3A3/w_1280%2Cc_limit/Maggi-bodyweight-lat-pulldown.jpg"],
  9: ["https://www.mensfitness.com/.image/MjA3OTE1MjA1MjQ0NDk0ODg1/goblet-squat.jpg?io=1&profile=w2560&x=0&y=0"],
  10: ["https://hips.hearstapps.com/hmg-prod/images/mh-dumbell-romanian-1532536759.png?crop=1xw%3A1xh%3Bcenter"],
  11: ["https://www.svenskhalsokost.se/images/artiklar/_dsc1349_892.jpg"],
  12: pair("Bodyweight_Squat"),
  13: ["https://cdn.prod.openfit.com/uploads/2019/05/14110159/Glute-Bridge-A.B.jpg"],
  14: ["https://img.runnersworld.de/_/bg%3AFFFFFF/f%3Abest/h%3A1238/rt%3Afill/w%3A2200/plain/35725.jpg"],
  15: ["https://nps.nikonimaging.com/technical_info/technical_solutions/d500_tips/impressions/img/img_03.jpg?v=ca15d63fbc2cd368969f"],
  16: ["https://themagic5.com/cdn/shop/files/Gfree.jpg?v=1678848502&width=1600"],
};
