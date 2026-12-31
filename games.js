/* The games on the site. Figures copied from Google Play on 29 December 2026.
   To add a game: copy a line, change the values, save.
   id     Google Play package name (com.impp. is added automatically)
   focus  for the big games: the part of each picture to keep when its sides are cut off (0 left, 50 middle, 100 right)
   kind   Trains and planes | Driving | Heavy machines | Puzzles
   installs, rating   leave as null when Google Play shows none, such as for a new game
   ios    the number in the game's App Store address; leave out when it is only on Google Play
   feature  1 gives the game the big panel with screenshots; for the first game of a kind
   cover  which of the shots the All games list shows: 0 is the first (used when left out), 1 the second
   tall   1 when the shots are upright phone pictures
   The first game of each kind gets the big tile.
   icon / shots   (the icon's value may be used as a shot too) which pictures of the game's Google Play page are used. The site shows its own copies from img/games.
                  After changing pictures on Google Play, or adding a game here, run "Update pictures.cmd" and upload
                  games.js and img/games. "own/train-1" is your own picture, in three sizes: img/own/train-1-large.jpg
                  (1280 x 720), -medium.jpg (800 x 450) and -small.jpg (240 x 135). A single picture works too: write its
                  path, such as "img/train.jpg". The update leaves your own pictures alone. */
window.PIC = (g, n, size) => {
  const ref = n === "icon" ? g.icon : g.shots[n]; if (/\.\w{3,4}$/.test(ref)) return ref;
  if (ref.startsWith("own/")) return window.OWN_PICS ? OWN_PICS[ref] : `img/${ref}-${size}.jpg`; /* OWN_PICS: only in the single-file preview */
  if (window.PICS_ONLINE) return `https://play-lh.googleusercontent.com/${ref}=${{ large: "w1280-h720", medium: "w800-h450", small: "w240-h135", tall: "w360-h640" }[size] || "s192"}${size ? "-rj-l80" : "-rw"}`; /* only in the single-file preview, to keep it small */
  return `img/games/${g.id}-${n === "icon" ? "icon.webp" : n + 1 + "-" + size + ".jpg"}?${ref.slice(-6)}`; /* the ending changes with the picture, so visitors never see an old copy */
};
window.GAMES = [
  { id: "city.traindriver.simulator", feature: 1, ios: "1477175589", name: "City Train Driver", kind: "Trains and planes", installs: "100M+", rating: 4.0, icon: "jIFVQU6S6WNKPFz520vfhamHbXDQUEcedRd3EFhZ59FJp5kH8NBBOQVSXDa3M7nDc-PRPzvaE1hA0dkgz9FLiA", shots: ["own/train-1", "own/train-2", "own/train-3"], focus: [83, 77, 50] },
  { id: "construction.simulator.forklift", feature: 1, name: "City Construction Simulator", kind: "Heavy machines", installs: "100M+", rating: 4.0, icon: "-XziMpKfC2PogEJdKs_7dmeNaQnWGKxvtPCbv5vHkLYoS5Xq4iE48TETJ1Kzd4UdR-5Xs1KDgkk3f6_QkWWt", shots: ["own/construction-1", "own/construction-2", "own/construction-3"], focus: [60, 30, 60] },
  { id: "truck.simulator.rescueexcavator", cover: 1, name: "Sand Excavator Simulator", kind: "Heavy machines", installs: "50M+", rating: 4.3, icon: "-54CIqiquRFLe3PWFlNMAQhcYnkJm2HMB2HQSNPiIaHgWep6GRHFvz5six-npJZ1HXmXSGXig-l7HI4ukowejO8", shots: ["Klw16KsgiqsJjNYaxvO6eMyh5kJOdcaX16D5BV5nSWLN3S1DGtTUIYbXMDmwGXS01JZ6nsoaTG8ZnN_2koVfjQ", "GwlGPU9kOZrOFcgZunrIqO-6Qz86s1qRpOEFcikKx6xjIvPiZhJZfeFyQ1s4QpCfjqGc_dpDncz7JQiGGb0vvtI", "dOI6iF4pzZ79LXS8Lh0Psbm89RDxnTznPNG_brBhXFj8FonTgDugYR22b2Eq9dJ_AoNcli1_vZyPecWfDeR-Rw"] },
  { id: "tramcarcontrol", name: "Tram Car Traffic Control", kind: "Trains and planes", installs: "10K+", rating: null, icon: "XxQnIFy7e9ETX6dWNzKaZ74-Q8HSi2LegCHteAyF2-FlPS41rpOYm4aTO3aPthfrFslHaxVPbbEMgHEpdWhd", shots: ["bsFub22IkVTEPj3a-OhoyjW3_JBn1amunVhhcAeMwgDKXUQ2_vjyYIyHxiZ94LQvPIZ0z6aVAEEJXPUt0_7ppQ"] },
  { id: "cityair.plane.driver", cover: 1, name: "Pilot Flight Simulator", kind: "Trains and planes", installs: "10M+", rating: 3.7, icon: "b8wMp1Z0f19RSvzrDni_i5pYhy3gyvxupfClYdelSbSADKaQmEEHCs5c6H0mSo3DMUTQCLrQXWivyFlLZVNI", shots: ["XjqvHsywG5l5e-KR1ab-LpeNB-d1ryOG_BVOKf_ORqOttnD-whmZYIdbQqeTlGD6_dd1QBo30Yx6Q9Qksiffjw", "0-h1rr_soWtMRN1I0pLaqykCAC-Cxcsa5aaztl8Fs1B6dYI_eAnTWVmJKihdVzs-VTXFfS4kxRHRrAprY3wmeQ", "2KOXlLBQ6hG5hZZ-HMdm429--i3ry0aoi94-yMEm5hN36Ec9miCJevd9K5VGLq9L36n6uDgPKLcFQFIFyahkrQ"] },
  { id: "monstertruck.death.race", ios: "6587567555", cover: 1, name: "Monster Truck Off Road Racing", kind: "Driving", installs: "1M+", rating: 4.1, icon: "eEtWdlv7NF0sKTOYwXctEjfAUCVa7aJ8Dm5-0jjHRx9pE8DlC3CGNFNSa94F2k-l2UoPsMH-FXijU50k_TUMqw", shots: ["own/monster-1", "own/monster-2", "own/monster-3"] },
  { id: "drivingschool.cardriver2016.test", name: "Open World Car Driving", kind: "Driving", installs: "5M+", rating: 3.2, icon: "r6Bq3V9yuCCuvPkAwxbWJ17idiWGbeMzEhQL4rIQZDJHMU8ouKEJLUBLrwUPQz9fIhbZTxUsohsP5-mWVJxo", shots: ["RgHnRV2FRtz8xZZdLMnnVGex_DBOl8O8jiqIot9DC2mICXu8uX6BgEAm5tXKpMlWgBPdMqmV5Hz_pfeyhg5H9Q", "l3Adil9LQw5yvm6iTowbm0DzUOdAOM_KBYZ1E8_p-IadC4ZaLuyUt67zRqFsQml-1Y0fF1lkCnIXnjL-mWC0dQ"] },
  { id: "modern.carparking.drivingschool", name: "Modern Car Driving School", kind: "Driving", installs: "1M+", rating: 4.7, icon: "0FJrmb-MroJqG_6Yszprt0ZM_TTNFPnoKug0Ozp4yAB5nfTMmkkOu1DlSr4kVK5XHIaubv7Dj37Ng-crDEL4ZA", shots: ["SD00elV6kifg06NIpIC0iSA3FDsfeOyLu2GjiUkq6DcMr9Ef-apHlwP6Qskkg91BJ3bdFII9D12MZdvqnA0Luw", "sqvSSraLCqPvSv5H8S1HeJ_UfTW0phk0g9FXwfoGYEznE5-c5AXHOkOLIQxiZ110ODYZCvJvyg09ZTiv5wEuvQ"] },
  { id: "forklift.driver.games", name: "Real Forklift Simulator", kind: "Heavy machines", installs: "1M+", rating: 4.4, icon: "nOqCsSb-ecdU1rxFGKdIBTJGQwPasHvFgp8E3fv9oCx8GNP38zYS3vrat1ppuEIvqDLVUy8IpTXCoK9Uza2x", shots: ["3mlCuHoddNYsKsG0k-jIS4rv7Mg4tmWayf8_HKxPrzx6-HwY0ISuynwKe1UCnU6pzOdONl9IwwnhBJWkhX0X", "ASYNM0msRGj0ZKeE_c_G3yQG24wR4VRrA4KU38Bhg2QscI4BhDSh3bZ7nkRYNUGbdg5Ouh4GFMq7wUNBg5MBlw"] },
  { id: "mega.ramp.stunt.muscle.car", cover: 1, name: "Mega Ramp Car Stunts", kind: "Driving", installs: "1M+", rating: 3.7, icon: "o8w3vjFRvdzRDa4DKkxLokB-79OT4KSRAdUgEDeSA19CjzxKq1DEkubybPAAeZaAktq_WDZyveyz-vkypF4efg", shots: ["BWZZXzAYHJcbDozgu37tpeZDQk3Kh_t41v47ShJXttoRl4ECwz3xcsg6GbebxCdGzDJpmkh7BTuiZ8ZA5P1-", "F7-Cgwvwo7vZHcH9-lHw72YhV-LRJmZ3JzRYDQJU1kEarqOEDiMb2EMJq9XbiTekMirhn8CUqFR-3b6GFEKsYQA"] },
  { id: "offroad.bus.driving.simulator", cover: 1, name: "Off Road Bus Simulator", kind: "Driving", installs: "1M+", rating: 3.6, icon: "NGmqGUTOPYklUE8_-KGf0S7wZNnEeZpitagsw4TjQKyNONTUxxnJ6LkbiaP7gxC-bFkEn6CaotavuwqUY0M", shots: ["98m-JvQ0BgDVkIrRH8HugZzriS6oxDSH0thKjyODjkfowyydEj4WlwWRnwL8bwpoEltlNeiBHBQL81MkKp-KHw", "YSkMhuV3_cLz_N7j6-US0Y5HBmb5x6sjUXpl2vIfbJssBRR2gBvcKqvTm13cZJROPEQ-CNyfYc5EVgrSqgsEQ78"] },
  { id: "match.puzzle.blockjam", name: "Crazy Block Jam", kind: "Puzzles", installs: "50K+", rating: null, icon: "Cz3YHLMFy2UmVtaezKXrZ20fSPCLIq_FaYXSFU4jqWjT5Z8lJzYKdkfngFNBKrPtTplbmpH3y6Lqk4P4gWlr-A", shots: ["Cz3YHLMFy2UmVtaezKXrZ20fSPCLIq_FaYXSFU4jqWjT5Z8lJzYKdkfngFNBKrPtTplbmpH3y6Lqk4P4gWlr-A"] },
  { id: "ultimate.trucksimulator.game", ios: "6468025707", name: "Truck Driving: Open World", kind: "Driving", installs: "500K+", rating: 3.9, icon: "WjV9_pjE8I3SZ8Fu1cUBhfSzms_jNvrao-Lvau_B89IpIALOdFABQgdC_Bh94gzkA1uVpqFUuK7YBdwEJZpUZn0", shots: ["r5haMEKmPoHKbSEtwiRx4vopmPgNhRG2QyYkzEmJYtKDyiIX7riygvdPZBk8yRONYH-vW-p08ncGML1_SZlF0Q", "ixTiMUVmgROSj5G-j8hBypEXAfXX_YhV7dIlkIhE_FRFAu6ECc5WvtEnwQJQu6pqA9noeE0wzBFLOrNh4UGr8A"] },
  { id: "openworld.cars.racing.simulators", ios: "6744608098", name: "Crazy Driving: Street Race", kind: "Driving", installs: "500K+", rating: 4.0, icon: "7AJayAw9i4ya7-DmuAnN3qkZR5inVb_qZ6_hROQsHiKNz6kHzgnHj20PRV5Ios1Ww4jyaVM2uGP4QoiIQQtZcw", shots: ["q0RmG2cw4mwxh6VrgWebpFshrXd1fl4MNFsopkrYB9Z9eoDIa55khSrwgiY8L0LMfpKTjU6StsbRh-xcPEjS-Q", "pcsb/AEecphap4JC2pK4PR5SYcKQhyba-JAMRXvq7G5L2jgPg4nCNrh6n6IIuZsSpVeUlLG2oenZiijth2gdbe3SyFJ3ouZVNdejzJVU", "7Np3e83mE8nWlXj7zGCxvzwuShZwqptB1vMUYn0zXsG5lMFuGWQsMJih_T9x_nLsknKXzbUwLpdyaGYlKNIZcQ"] },
  { id: "autorickshaw.tuktuk.game", name: "Auto Rickshaw 3D", kind: "Driving", installs: "500K+", rating: 3.8, icon: "jaRH-OamDlTu6zDz6UUhMjYcLLB72QK_KqJl2P-ID5Zk80I31RYupM-dfPyHIXfRegDfzdbuXSwxoEcYYASFGA", shots: ["fQ6tt_GIIuz6fqHE_SwTeqDtqFXT1Ahw915N9wUm_z_6pD8NZVAuWBlyFjEt90TrkY2ADl2WrAhumN4rQCOg9A"] },
  { id: "carparking.master.cargames", name: "Car Parking: Master", kind: "Driving", installs: "100K+", rating: 4.9, icon: "_AWdbdKMwnGYo-D8A1sqIe2U-XFcsSYKFTTpmzEnWnBfy5OY07jHEhy1sb8_HmptzDuBQOPyd5i-YLCXJMS8", shots: ["HPhZQAzx4juLWNB8JYpFLjkfB1MfeEX15Bihj0vZNlEY8pWds2RspulRlNN49bc6qncJGAAVlb-xxjjr-XT9CfA"] },
  { id: "carescape.traffic.puzzle.game", ios: "6738165029", tall: 1, name: "Car Escape", kind: "Puzzles", installs: "100K+", rating: null, icon: "luv35LTpiIA9icNK364BP0KTLcg0VteyBmCLi_41A4_FnVRxaGQ6ncx5anchMyYJ035rRgAdIU5KWV_TnxZDwQ", shots: ["ypxCyTQuTylqcuc4--hT8poGBnxk--nBBb64FfflvhJfa0D5iihMpgoxhUMf2A1fZ4Yrl9n2tMIcWolUm4hzmw"] },
  { id: "tangle.fishrescue.color", tall: 1, name: "Tangle Fish Rescue", kind: "Puzzles", installs: "100K+", rating: 3.0, icon: "bQhVtZlYv6Vc4dVgb2xGdonC0jaWZ_Z22qhu3uu3a-HIK7Ggdw9PV3Sgy0CGhn4-PNFX66plJtGLXdapICr9flE", shots: ["AtgdtrymY5GMwtdhL1qvjDBue8qLS3ckfZizqeo7pml5IRfMC5GZr-alGbEFxJvyvOR0l3QBnk4Ny7wc0hdiWg"] },
  { id: "room.word.sort", tall: 1, name: "Room Word Sort", kind: "Puzzles", installs: null, rating: null, icon: "pcsb/AEecphZ9n3Pr7Z0AindY8DnMl_N112Uzr9R8HBZyrf3VBkRtA5aZVqFTPv4VrP-4IHzuocLyNMoatvWkDGrgp4rPD0M4UBfrEmg", shots: ["pcsb/AEecphb9btfN2cOK4NAgLdB2SHVwOr-8Cg6RI6R_fs6iODJ_XgnjLS_MLJDGBIhJ-2HHNkuBo9mGTjoVcqaNSdo9xWuC7iU2Kx8"] },
  { id: "screw.puzzle.sort.racing", tall: 1, name: "Screw Puzzle Jam", kind: "Puzzles", installs: "10K+", rating: null, icon: "bDezqwJsQiu-YZC4kTTncuHjDrG1C6vvKNR0oxlQDkEl_ZivTXWN0exsPpK0Kiulbc4eXnROvxHsG3e-8TVrDJ8", shots: ["fVW4NTLaBuKlFeX1bDuLRRM8pexnNjtAmIfYYs4oqGBWtXptr0qYzePH9Md33tNLFmR9F0hqFD_0-fnOY8iAdA"] }
];
/* One line that introduces each game in the list. */
const LINES = {
  "city.traindriver.simulator": "Drive passenger trains between busy city stations.",
  "construction.simulator.forklift": "Run diggers, trucks and cranes on a full building site.",
  "truck.simulator.rescueexcavator": "Dig sand by the bucket and load it onto trucks.",
  "cityair.plane.driver": "Fly passenger jets from take-off to landing.",
  "monstertruck.death.race": "Race giant trucks over dirt, ramps and rivers.",
  "drivingschool.cardriver2016.test": "Roam a city by car, or step out and walk it.",
  "modern.carparking.drivingschool": "Learn signals, lanes and parking from behind the wheel.",
  "forklift.driver.games": "Lift, stack and move cargo around a busy yard.",
  "mega.ramp.stunt.muscle.car": "Hit sky-high ramps and try to land the car.",
  "offroad.bus.driving.simulator": "Take a full bus along narrow mountain roads.",
  "room.word.sort": "Tap letters to spell words and tidy each room.",
  "ultimate.trucksimulator.game": "Haul cargo down long open highways.",
  "openworld.cars.racing.simulators": "Drift and race muscle cars on mountain roads.",
  "autorickshaw.tuktuk.game": "Pick up passengers in a three-wheeled tuk tuk.",
  "carparking.master.cargames": "Thread a 4x4 through cones and park it cleanly.",
  "carescape.traffic.puzzle.game": "Clear a jammed car park, one car at a time.",
  "tangle.fishrescue.color": "Untangle the coloured ropes and free the fish.",
  "match.puzzle.blockjam": "Match the coloured blocks to clear the board.",
  "tramcarcontrol": "Keep city trams and traffic moving safely.",
  "screw.puzzle.sort.racing": "Sort the screws by colour to solve each board."
};
GAMES.forEach(g => { g.line = LINES[g.id]; });