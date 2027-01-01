/**
 * What the lists in the database start with. Only used once, while they are
 * still empty. After that, change them in the database. See lists.ts.
 */
import type { Category } from "./collections.js";

const photo = (id: string) =>
  `https://images.unsplash.com/photo-${id}?q=80&w=1600&auto=format&fit=crop`;

export const STARTING_CATEGORIES: Omit<Category, "position">[] = [
  {
    _id: "photography",
    label: "Photography Studio",
    blurb: "Spaces made for the perfect shot.",
    image: photo("1471341971476-ae15ff5dd4ea"),
    imageAlt: "Photography studio with a white cyclorama wall and lighting rigs",
    equipment: [
      "Cyclorama wall",
      "Continuous LED lights",
      "Softboxes",
      "Reflectors",
      "Light stands",
      "Backdrop papers",
      "Tripods",
      "Color gels",
    ],
    samplePhotos: [
      photo("1471341971476-ae15ff5dd4ea"),
      photo("1519710164239-da123dc03ef4"),
      photo("1516035069371-29a1b244cc32"),
    ],
  },
  {
    _id: "film",
    label: "Film & Video",
    blurb: "Room to bring stories to life.",
    image: photo("1485846234645-a62644f84728"),
    imageAlt: "Film clapperboard held up on an outdoor set",
    equipment: [
      "Cinema camera rig",
      "Lighting kit",
      "Sound recorders",
      "Grip & stands",
      "Green screen",
      "Teleprompter",
      "Dolly",
      "Monitors",
    ],
    samplePhotos: [
      photo("1500634245200-e5245c7574ef"),
      photo("1485846234645-a62644f84728"),
      photo("1500462918059-b1a0cb512f1d"),
    ],
  },
  {
    _id: "podcast",
    label: "Podcast Room",
    blurb: "Find your voice, and a place to share it.",
    image: photo("1590602847861-f357a9332bbc"),
    imageAlt: "Podcast microphone on a boom arm against a dark background",
    equipment: [
      "Broadcast microphones",
      "Boom arms",
      "Audio interface",
      "Mixer",
      "Headphones",
      "Acoustic panels",
      "SD recorders",
      "On-screen monitors",
    ],
    samplePhotos: [
      photo("1590602847861-f357a9332bbc"),
      photo("1478737270239-2f02b77fc618"),
      photo("1540574163026-643ea20ade25"),
    ],
  },
  {
    _id: "music",
    label: "Music Studio",
    blurb: "Make space for your sound.",
    image: photo("1598488035139-bdbb2231ce04"),
    imageAlt: "Music production room with guitars and a mixing console",
    equipment: [
      "Mixing console",
      "Studio monitors",
      "Condenser microphones",
      "Keyboard",
      "Electric & bass guitars",
      "Drum kit",
      "Headphone amp",
      "DAW workstation",
    ],
    samplePhotos: [
      photo("1598488035139-bdbb2231ce04"),
      photo("1514320291840-2e0a9bf2a9ae"),
      photo("1497366754035-f200968a6e72"),
    ],
  },
  {
    _id: "art",
    label: "Art & Creative Space",
    blurb: "Room to experiment, explore and create.",
    image: photo("1520333789090-1afc82db536a"),
    imageAlt: "Artist working at a table with brushes and paints",
    equipment: [
      "Work tables",
      "Easels",
      "Pottery wheel",
      "Kiln",
      "Drawing boards",
      "Storage shelving",
      "Utility sink",
      "Exhibition wall",
    ],
    samplePhotos: [
      photo("1520333789090-1afc82db536a"),
      photo("1554907984-15263bfd63bd"),
      photo("1505577058444-a3dab90d4253"),
    ],
  },
];

export const STARTING_AMENITIES = [
  "Wi-Fi",
  "Air conditioning",
  "Power outlets",
  "Parking",
  "Elevator access",
  "Lounging area",
  "Changing area",
  "Makeup station",
  "Kitchenette",
  "Wheelchair accessible",
];
