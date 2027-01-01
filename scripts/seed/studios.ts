/** Sample studios and their hosts. Everything here is made up. */
import type { StudioDetails } from "../../src/studio-rules.js";

const photo = (id: string) =>
  `https://images.unsplash.com/photo-${id}?q=80&w=1600&auto=format&fit=crop`;

const PHOTOS = {
  cyclorama: photo("1471341971476-ae15ff5dd4ea"),
  cameraFlatlay: photo("1516035069371-29a1b244cc32"),
  canon: photo("1502920917128-1aa500764cbd"),
  polaroid: photo("1526170375885-4d8ecf77b99f"),
  filmCamera: photo("1500634245200-e5245c7574ef"),
  photographer: photo("1493863641943-9b68992a8d07"),
  clapperboard: photo("1485846234645-a62644f84728"),
  concert: photo("1459749411175-04bf5292ceea"),
  guitars: photo("1598488035139-bdbb2231ce04"),
  rehearsal: photo("1514320291840-2e0a9bf2a9ae"),
  condenserMic: photo("1478737270239-2f02b77fc618"),
  stageMic: photo("1516280440614-37939bbacd81"),
  broadcastMic: photo("1590602847861-f357a9332bbc"),
  silverMic: photo("1554446422-d05db23719d2"),
  headphones: photo("1487215078519-e21cc028cb29"),
  neon: photo("1500462918059-b1a0cb512f1d"),
  sofa: photo("1540574163026-643ea20ade25"),
  glass: photo("1497366754035-f200968a6e72"),
  daylight: photo("1519710164239-da123dc03ef4"),
  moroccan: photo("1505577058444-a3dab90d4253"),
  painterDesk: photo("1520333789090-1afc82db536a"),
  mural: photo("1547891654-e66ed7ebb968"),
  gallery: photo("1554907984-15263bfd63bd"),
  auditorium: photo("1587825140708-dfaf72ae4b04"),
};

const open = (from: string, to: string) => ({ open: from, close: to });

/** Closed on Friday, the local day off. */
const DAYTIME: StudioDetails["weeklyHours"] = {
  "0": open("09:00", "21:00"),
  "1": open("09:00", "21:00"),
  "2": open("09:00", "21:00"),
  "3": open("09:00", "21:00"),
  "4": open("09:00", "21:00"),
  "5": null,
  "6": open("10:00", "20:00"),
};

const LATE: StudioDetails["weeklyHours"] = {
  "0": open("08:00", "23:00"),
  "1": open("08:00", "23:00"),
  "2": open("08:00", "23:00"),
  "3": open("08:00", "23:00"),
  "4": open("08:00", "23:00"),
  "5": open("14:00", "23:00"),
  "6": open("10:00", "22:00"),
};

interface SampleReview {
  author: string;
  context: string;
  rating: number;
  date: string;
  text: string;
}

export interface SampleStudio {
  host: { name: string; email: string; since: string; bio: string };
  studio: StudioDetails;
  reviews: SampleReview[];
}

const defaults = {
  city: "Dhaka",
  unavailableDates: [],
  status: "active" as const,
};

const review = (
  author: string,
  context: string,
  rating: number,
  date: string,
  text: string,
): SampleReview => ({ author, context, rating, date, text });

export const SAMPLE_STUDIOS: SampleStudio[] = [
  {
    host: {
      name: "Arif Rahman",
      email: "arif.rahman@example.com",
      since: "2025-01-12",
      bio: "Photographer and set builder. I keep the cyclorama freshly painted and I'm usually next door if you need a hand.",
    },
    studio: {
      ...defaults,
      name: "The White Room Studio",
      tagline: "A bright, versatile space with a full cyclorama for photo and video.",
      description:
        "The White Room is built around a white cyclorama wall that is repainted every month. Large north-facing windows give soft daylight for most of the day, and blackout blinds turn it into a dark room in a minute.\n\nThe lighting kit is included in the hourly rate. There is a separate changing area, a makeup table and a sofa corner for clients.\n\nThe lift fits a clothing rack, and there is street parking in front of the building.",
      category: "photography",
      area: "Gulshan 2",
      address: "Road 41, Gulshan 2, Dhaka 1212",
      capacity: 10,
      sizeSqft: 1200,
      hourlyRate: 45,
      securityDeposit: 100,
      minHours: 2,
      maxHours: 10,
      cancellationPolicy: "moderate",
      images: [PHOTOS.cyclorama, PHOTOS.cameraFlatlay, PHOTOS.sofa, PHOTOS.canon, PHOTOS.daylight],
      equipment: ["Cyclorama wall", "Continuous LED lights", "Softboxes", "Reflectors", "Light stands"],
      amenities: ["Wi-Fi", "Air conditioning", "Changing area", "Makeup station", "Power outlets", "Elevator access"],
      weeklyHours: DAYTIME,
      advanceWindowDays: 60,
    },
    reviews: [
      review("Samira Ahmed", "Product shoot", 5, "2026-11-18", "Beautiful natural light. The cyclorama was spotless and Arif helped us set up the softboxes."),
      review("Daniyal Noor", "Brand video", 5, "2026-10-02", "Four of us worked here all day without getting in each other's way. The changing area was a big help."),
      review("Ishita Rahman", "Portrait session", 5, "2026-08-21", "Exactly like the photos. The blinds close fully, so we could shoot both daylight and studio looks."),
      review("Rafid Chowdhury", "Lookbook", 4, "2026-06-09", "Great room and gear. Parking took a while on a weekday afternoon."),
    ],
  },
  {
    host: {
      name: "Nusrat Chowdhury",
      email: "nusrat.chowdhury@example.com",
      since: "2025-03-04",
      bio: "Stylist turned host. I designed Glass House to feel calm, even in the middle of Banani.",
    },
    studio: {
      ...defaults,
      name: "Gulshan Glass House",
      tagline: "Glass walls and soft light for fashion, portraits and content days.",
      description:
        "Floor-to-ceiling glass on two sides, pale floors and very little furniture. The light is softest before noon and turns warm after four.\n\nThere is a styling corner with a steamer and a full-length mirror, and a small lounge for breaks.\n\nIt suits crews of up to eight. For loud work, please choose another room: the neighbours are close.",
      category: "photography",
      area: "Banani",
      address: "Road 11, Banani, Dhaka 1213",
      capacity: 8,
      sizeSqft: 850,
      hourlyRate: 38,
      securityDeposit: 80,
      minHours: 2,
      maxHours: 8,
      cancellationPolicy: "flexible",
      images: [PHOTOS.glass, PHOTOS.daylight, PHOTOS.sofa, PHOTOS.polaroid],
      equipment: ["Softboxes", "Reflectors", "Light stands", "Backdrop papers"],
      amenities: ["Wi-Fi", "Air conditioning", "Changing area", "Kitchenette", "Power outlets"],
      weeklyHours: DAYTIME,
      advanceWindowDays: 45,
    },
    reviews: [
      review("Lubna Haque", "Fashion lookbook", 5, "2026-12-03", "The morning light did half the work for us. Very clean and quiet."),
      review("Tanvir Alam", "Founder portraits", 4, "2026-09-15", "Lovely space. It gets warm near the glass at midday, so book early."),
      review("Maliha Sultana", "Content day", 5, "2026-07-27", "We made two weeks of posts in four hours. The steamer saved us."),
    ],
  },
  {
    host: {
      name: "Farhan Kabir",
      email: "farhan.kabir@example.com",
      since: "2024-06-20",
      bio: "I worked on commercial sets for ten years before turning this warehouse into a stage with room to move.",
    },
    studio: {
      ...defaults,
      name: "Blue Barn Soundstage",
      tagline: "A full soundstage with a lighting grid and a green screen room.",
      description:
        "A converted warehouse with 20 feet of clearance and a rigging grid over the whole floor. Blackout curtains run on all four sides.\n\nThe green screen room next door is included. There is a control corner for the camera and sound team, and a loading door wide enough for a van.\n\nBookings start at three hours, because that is how long a proper setup takes.",
      category: "film",
      area: "Tejgaon",
      address: "Link Road, Tejgaon Industrial Area, Dhaka 1208",
      capacity: 20,
      sizeSqft: 2600,
      hourlyRate: 95,
      securityDeposit: 250,
      minHours: 3,
      maxHours: 12,
      cancellationPolicy: "strict",
      images: [PHOTOS.clapperboard, PHOTOS.auditorium, PHOTOS.neon, PHOTOS.glass],
      equipment: ["Green screen", "Lighting kit", "Grip & stands", "Monitors", "Sound recorders", "Dolly"],
      amenities: ["Wi-Fi", "Air conditioning", "Parking", "Power outlets", "Wheelchair accessible", "Kitchenette"],
      weeklyHours: LATE,
      advanceWindowDays: 30,
    },
    reviews: [
      review("Zubair Hasan", "TV commercial", 5, "2026-11-29", "The grid and the loading door saved us half a day. Farhan knows what a crew needs."),
      review("Samira Ahmed", "Music video", 5, "2026-10-19", "Big, dark and quiet. The green screen is evenly lit from corner to corner."),
      review("Adnan Karim", "Short film", 4, "2026-05-30", "A real stage at a fair price. Bring your own gels."),
    ],
  },
  {
    host: {
      name: "Tanjim Haque",
      email: "tanjim.haque@example.com",
      since: "2025-02-17",
      bio: "I shoot music videos around Dhaka, and built this stage after renting too many rooms with bad lamps.",
    },
    studio: {
      ...defaults,
      name: "Pink & Orange Light Stage",
      tagline: "A compact neon stage for music videos and bold portraits.",
      description:
        "Programmable LED washes cover three walls, and the haze machine keeps the beams soft. Pick one of the saved looks or build your own on the light console.\n\nThe room is small on purpose. One camera operator and a couple of performers fit comfortably.\n\nHaze fluid is included. Please air the room for ten minutes before you leave.",
      category: "film",
      area: "Dhanmondi",
      address: "Road 27, Dhanmondi, Dhaka 1209",
      capacity: 6,
      sizeSqft: 520,
      hourlyRate: 42,
      securityDeposit: 90,
      minHours: 2,
      maxHours: 8,
      cancellationPolicy: "flexible",
      images: [PHOTOS.neon, PHOTOS.concert, PHOTOS.clapperboard],
      equipment: ["LED wash lights", "Haze machine", "Light console", "Monitors"],
      amenities: ["Wi-Fi", "Air conditioning", "Changing area", "Power outlets"],
      weeklyHours: DAYTIME,
      advanceWindowDays: 30,
    },
    reviews: [
      review("Nabila Karim", "Performance video", 5, "2026-10-08", "The saved light looks are brilliant. We were filming within twenty minutes."),
      review("Rafid Chowdhury", "Portraits", 4, "2026-08-14", "So much colour. It's a small room, so keep the crew small too."),
    ],
  },
  {
    host: {
      name: "Raisa Anjum",
      email: "raisa.anjum@example.com",
      since: "2024-04-09",
      bio: "I produce two design podcasts and tuned this room until it sounded right on both.",
    },
    studio: {
      ...defaults,
      name: "Mic & Mural Podcast Hub",
      tagline: "A treated podcast room with broadcast mics and a mural that films well.",
      description:
        "Four broadcast microphones sit on boom arms around a solid ash table. Acoustic panels keep the sound dry and close.\n\nLocal artists painted the walls, so video episodes look good from every seat. Three camera positions are marked on the floor.\n\nYou leave with a separate recording for each microphone.",
      category: "podcast",
      area: "Dhanmondi",
      address: "Road 4, Dhanmondi, Dhaka 1205",
      capacity: 4,
      sizeSqft: 400,
      hourlyRate: 28,
      securityDeposit: 50,
      minHours: 1,
      maxHours: 6,
      cancellationPolicy: "flexible",
      images: [PHOTOS.broadcastMic, PHOTOS.silverMic, PHOTOS.headphones, PHOTOS.condenserMic],
      equipment: ["Broadcast microphones", "Boom arms", "Audio interface", "Mixer", "Headphones", "Acoustic panels"],
      amenities: ["Wi-Fi", "Air conditioning", "Power outlets", "Kitchenette"],
      weeklyHours: DAYTIME,
      advanceWindowDays: 45,
    },
    reviews: [
      review("Ishita Rahman", "Interview podcast", 5, "2026-12-11", "Clean sound from all four mics, and the files were ready before we had packed up."),
      review("Daniyal Noor", "Video podcast", 5, "2026-11-05", "The mural looks great on camera. We've booked it every week since."),
      review("Lubna Haque", "Panel talk", 5, "2026-09-22", "Comfortable for three hours of talking. The air conditioning is silent."),
      review("Adnan Karim", "First episode", 5, "2026-07-02", "Raisa showed us how to sit and where to talk. Perfect for beginners."),
    ],
  },
  {
    host: {
      name: "Imran Sadiq",
      email: "imran.sadiq@example.com",
      since: "2025-09-01",
      bio: "Voice artist. I built this booth after years of recording in flats with noisy streets.",
    },
    studio: {
      ...defaults,
      name: "The Quiet Room",
      tagline: "A sealed booth for voiceover, dubbing and narration.",
      description:
        "An isolation booth with a floating floor faces a small control room. You won't hear a single rickshaw.\n\nIt works best for one voice at a time, with a director or producer listening in. Remote sessions are easy: the talkback system connects to a video call.\n\nBring your script on paper or on a tablet. There is a stand for both.",
      category: "podcast",
      area: "Uttara",
      address: "Sector 7, Uttara, Dhaka 1230",
      capacity: 3,
      sizeSqft: 350,
      hourlyRate: 24,
      securityDeposit: 40,
      minHours: 1,
      maxHours: 6,
      cancellationPolicy: "moderate",
      images: [PHOTOS.condenserMic, PHOTOS.broadcastMic, PHOTOS.headphones],
      equipment: ["Condenser microphones", "Isolation booth", "Talkback system", "Studio monitors", "Headphones"],
      amenities: ["Wi-Fi", "Air conditioning", "Power outlets"],
      weeklyHours: DAYTIME,
      advanceWindowDays: 21,
    },
    reviews: [
      review("Maliha Sultana", "Audiobook", 5, "2026-10-26", "Three hours of reading without one retake for noise."),
      review("Zubair Hasan", "Dubbing", 4, "2026-06-18", "Very quiet and well equipped. The booth is snug for two people."),
    ],
  },
  {
    host: {
      name: "Shohan Mahmud",
      email: "shohan.mahmud@example.com",
      since: "2024-08-15",
      bio: "I play bass in two bands and stock this room with the gear I wished other studios had.",
    },
    studio: {
      ...defaults,
      name: "Amplifier Room",
      tagline: "A rehearsal and recording room with the backline already plugged in.",
      description:
        "The drums, amps and keyboard stay set up, tuned and ready for microphones. Walk in, plug in and play.\n\nThe live room has an honest, slightly bright sound. A control room next door lets you record rough mixes of every take.\n\nLate evenings are popular with bands, so book those early.",
      category: "music",
      area: "Mohakhali",
      address: "Industry Lane, Mohakhali, Dhaka 1212",
      capacity: 8,
      sizeSqft: 900,
      hourlyRate: 30,
      securityDeposit: 75,
      minHours: 2,
      maxHours: 10,
      cancellationPolicy: "flexible",
      images: [PHOTOS.rehearsal, PHOTOS.guitars, PHOTOS.stageMic, PHOTOS.concert],
      equipment: ["Drum kit", "Electric & bass guitars", "Keyboard", "Mixing console", "Studio monitors", "Condenser microphones"],
      amenities: ["Wi-Fi", "Air conditioning", "Parking", "Power outlets", "Lounging area"],
      weeklyHours: LATE,
      advanceWindowDays: 30,
    },
    reviews: [
      review("Tanvir Alam", "Band rehearsal", 5, "2026-12-15", "Everything worked from the first minute. The kit sounds great."),
      review("Nabila Karim", "Demo recording", 5, "2026-11-20", "We recorded four songs in an evening. Rough mixes came out better than expected."),
      review("Rafid Chowdhury", "Weekly rehearsal", 4, "2026-10-11", "Our regular room. It can be hard to get a Saturday night."),
      review("Adnan Karim", "Songwriting", 5, "2026-08-06", "Good amps, good coffee and nobody telling us to turn it down."),
      review("Samira Ahmed", "Live session video", 4, "2026-05-12", "Plenty of character. We brought two extra lights for filming."),
    ],
  },
  {
    host: {
      name: "Mehjabin Karim",
      email: "mehjabin.karim@example.com",
      since: "2024-11-23",
      bio: "Illustrator and teacher. The Yellow Loft runs on tea and a few helpful former students.",
    },
    studio: {
      ...defaults,
      name: "The Yellow Loft Workshop",
      tagline: "A skylit art loft with work tables, easels and a small kiln.",
      description:
        "Long work tables for twelve, easels, a sewing corner and a small kiln under a row of skylights. Morning light is the best, which is why illustrators come early.\n\nThe mezzanine has four quiet desks for sketching or writing.\n\nIt suits workshops, small exhibitions and slow, careful work. Kiln firings need a day's notice.",
      category: "art",
      area: "Lalbagh",
      address: "Lalbagh Road, Lalbagh, Dhaka 1211",
      capacity: 12,
      sizeSqft: 1100,
      hourlyRate: 22,
      securityDeposit: 50,
      minHours: 2,
      maxHours: 8,
      cancellationPolicy: "flexible",
      images: [PHOTOS.painterDesk, PHOTOS.gallery, PHOTOS.mural, PHOTOS.moroccan],
      equipment: ["Work tables", "Easels", "Drawing boards", "Kiln", "Pottery wheel", "Storage shelving"],
      amenities: ["Wi-Fi", "Air conditioning", "Kitchenette", "Wheelchair accessible", "Power outlets"],
      weeklyHours: DAYTIME,
      advanceWindowDays: 45,
    },
    reviews: [
      review("Maliha Sultana", "Illustration class", 5, "2026-11-12", "Ten of us had plenty of room. The skylights make colours look right."),
      review("Ishita Rahman", "Pottery weekend", 5, "2026-09-05", "The kiln and wheel were ready when we arrived. So relaxing."),
      review("Zubair Hasan", "Small exhibition", 4, "2026-07-19", "A charming place to show work. The stairs to the mezzanine are steep."),
    ],
  },
  {
    host: {
      name: "Zayan Rahman",
      email: "zayan.rahman@example.com",
      since: "2024-05-30",
      bio: "I mix independent records in Dhaka and share the room on the days I'm not in it.",
    },
    studio: {
      ...defaults,
      name: "Midnight Phase Mix Room",
      tagline: "A tuned mixing room with analogue gear and a very long couch.",
      description:
        "The speakers are calibrated to the room, so a mix made here sounds the same everywhere else. A rack of analogue compressors and equalisers adds colour.\n\nBring your session files on a drive. The workstation runs the common audio programs, and the host helps you load your session.\n\nIt's a room for finishing records, not for recording loud bands.",
      category: "music",
      area: "Gulshan 1",
      address: "Road 50, Gulshan 1, Dhaka 1212",
      capacity: 3,
      sizeSqft: 300,
      hourlyRate: 40,
      securityDeposit: 120,
      minHours: 2,
      maxHours: 12,
      cancellationPolicy: "moderate",
      images: [PHOTOS.guitars, PHOTOS.headphones, PHOTOS.condenserMic],
      equipment: ["Studio monitors", "Mixing console", "Outboard rack", "DAW workstation", "Headphone amp"],
      amenities: ["Wi-Fi", "Air conditioning", "Kitchenette", "Power outlets", "Lounging area"],
      weeklyHours: LATE,
      advanceWindowDays: 21,
    },
    reviews: [
      review("Nabila Karim", "EP mixing", 5, "2026-12-07", "My mixes finally sound the same in the car. Worth every hour."),
      review("Tanvir Alam", "Mastering", 5, "2026-09-28", "Honest monitoring and a helpful host."),
    ],
  },
  {
    host: {
      name: "Sadia Islam",
      email: "sadia.islam@example.com",
      since: "2025-05-11",
      bio: "Theatre designer. This hall was our rehearsal space before it became a film floor.",
    },
    studio: {
      ...defaults,
      name: "Lantern Hall Film Floor",
      tagline: "An old hall with raked seating, for dialogue scenes and live recordings.",
      description:
        "Lantern Hall still has its raked seats and a low stage. It's quiet enough for dialogue, and the warm house lights look good on camera.\n\nUse the seats for a live audience of up to thirty, or fold half of them away for a flat floor.\n\nThere is a green room behind the stage, with mirrors and a kettle.",
      category: "film",
      area: "Segun Bagicha",
      address: "Topkhana Road, Segun Bagicha, Dhaka 1000",
      capacity: 35,
      sizeSqft: 1900,
      hourlyRate: 68,
      securityDeposit: 180,
      minHours: 3,
      maxHours: 10,
      cancellationPolicy: "strict",
      images: [PHOTOS.auditorium, PHOTOS.stageMic, PHOTOS.clapperboard],
      equipment: ["Lighting kit", "Sound recorders", "Grip & stands", "Teleprompter"],
      amenities: ["Wi-Fi", "Parking", "Changing area", "Makeup station", "Wheelchair accessible", "Power outlets"],
      weeklyHours: LATE,
      advanceWindowDays: 60,
    },
    reviews: [
      review("Adnan Karim", "Live show recording", 5, "2026-11-25", "Thirty guests, three cameras and no echo. The house lights are gorgeous."),
      review("Daniyal Noor", "Dialogue scene", 4, "2026-08-30", "Full of atmosphere. Allow some time for folding the seats."),
      review("Samira Ahmed", "Talk series", 5, "2026-06-24", "Guests loved the green room. We'll be back for season two."),
    ],
  },
  {
    host: {
      name: "Parveen Akter",
      email: "parveen.akter@example.com",
      since: "2025-07-06",
      bio: "Potter and printmaker. I like teaching people who think they can't draw.",
    },
    studio: {
      ...defaults,
      name: "Courtyard Clay & Print",
      tagline: "A courtyard workshop for pottery, printmaking and messy ideas.",
      description:
        "Two pottery wheels, an etching press and wide tables around a small courtyard. Nobody minds a mess here: the floor is tiled and there are two big sinks.\n\nClay and basic inks are on the shelf at cost price. Finished pots can stay on the drying rack for a week.\n\nChildren are welcome with an adult.",
      category: "art",
      area: "Lalmatia",
      address: "Block D, Lalmatia, Dhaka 1207",
      capacity: 9,
      sizeSqft: 760,
      hourlyRate: 18,
      securityDeposit: 30,
      minHours: 2,
      maxHours: 6,
      cancellationPolicy: "flexible",
      images: [PHOTOS.moroccan, PHOTOS.painterDesk, PHOTOS.gallery],
      equipment: ["Pottery wheel", "Work tables", "Utility sink", "Storage shelving", "Drawing boards"],
      amenities: ["Wi-Fi", "Kitchenette", "Lounging area", "Wheelchair accessible"],
      weeklyHours: DAYTIME,
      advanceWindowDays: 45,
    },
    reviews: [
      review("Lubna Haque", "Family pottery day", 5, "2026-12-19", "My daughter made her first bowl. Parveen is endlessly patient."),
      review("Maliha Sultana", "Print workshop", 4, "2026-10-14", "A lovely courtyard to work in. Bring an apron."),
    ],
  },
  {
    host: {
      name: "Kamal Uddin",
      email: "kamal.uddin@example.com",
      since: "2025-04-22",
      bio: "I collect old cameras and lend them out with the room. Ask me about film.",
    },
    studio: {
      ...defaults,
      name: "Filmhouse Portrait Corner",
      tagline: "A small portrait studio with classic film cameras and a darkroom.",
      description:
        "One painted canvas backdrop, one big window and a shelf of working film cameras you can borrow during your booking.\n\nThe darkroom next door develops black and white film. Chemicals are included, and the host can show you how the first time.\n\nIt's a slow kind of photography, for one or two people at a time.",
      category: "photography",
      area: "Baridhara",
      address: "Road 9, Baridhara, Dhaka 1212",
      capacity: 5,
      sizeSqft: 430,
      hourlyRate: 32,
      securityDeposit: 110,
      minHours: 1,
      maxHours: 6,
      cancellationPolicy: "moderate",
      images: [PHOTOS.filmCamera, PHOTOS.photographer, PHOTOS.polaroid],
      equipment: ["Backdrop papers", "Reflectors", "Tripods", "Film cameras", "Darkroom"],
      amenities: ["Wi-Fi", "Air conditioning", "Elevator access", "Power outlets"],
      weeklyHours: DAYTIME,
      advanceWindowDays: 30,
    },
    reviews: [
      review("Rafid Chowdhury", "Film portraits", 5, "2026-11-02", "I developed my first roll here. Kamal is a great teacher."),
      review("Nabila Karim", "Family portraits", 4, "2026-07-15", "Beautiful window light and a charming backdrop. A bit tight for five."),
    ],
  },
];

/** The studios of the test account: one live, one still a draft. */
export const TEST_ACCOUNT_STUDIOS: StudioDetails[] = [
  {
    ...defaults,
    name: "Corner Frame Studio",
    tagline: "A compact daylight studio for portraits and product photos.",
    description:
      "Corner Frame is a small, friendly studio: a white corner, a table for product photos and a curtained changing space at the back.\n\nIt fits one photographer and two people in front of the camera, which keeps the price down for smaller projects.\n\nThe building has a lift, and the nearest metro station is five minutes away.",
    category: "photography",
    area: "Mirpur 10",
    address: "Road 5, Mirpur 10, Dhaka 1216",
    capacity: 4,
    sizeSqft: 380,
    hourlyRate: 26,
    securityDeposit: 50,
    minHours: 1,
    maxHours: 8,
    cancellationPolicy: "flexible",
    images: [PHOTOS.cameraFlatlay, PHOTOS.daylight, PHOTOS.canon],
    equipment: ["Cyclorama wall", "Softboxes", "Tripods", "Backdrop papers"],
    amenities: ["Wi-Fi", "Air conditioning", "Changing area", "Elevator access"],
    weeklyHours: DAYTIME,
    advanceWindowDays: 60,
  },
  {
    ...defaults,
    name: "Second Voice Recording Room",
    tagline: "A small room for voiceovers and two-person podcasts.",
    description:
      "Two microphones, one table and thick curtains. I'm still taking photos and working out the opening hours before this goes live.",
    category: "podcast",
    area: "Mirpur 10",
    address: "Road 5, Mirpur 10, Dhaka 1216",
    capacity: 2,
    sizeSqft: 180,
    hourlyRate: 18,
    securityDeposit: 30,
    minHours: 1,
    maxHours: 5,
    cancellationPolicy: "flexible",
    images: [PHOTOS.silverMic],
    equipment: ["Condenser microphones", "Headphones", "Acoustic panels"],
    amenities: ["Wi-Fi", "Air conditioning"],
    weeklyHours: DAYTIME,
    advanceWindowDays: 30,
    status: "draft",
  },
];

export const TEST_ACCOUNT_REVIEWS: SampleReview[] = [
  review("Lubna Haque", "Product photos", 5, "2026-11-08", "Small but very well organised. I photographed thirty items in an afternoon."),
  review("Tanvir Alam", "Headshots", 4, "2026-09-10", "Good light and a friendly host. The metro is close, which helped."),
];
