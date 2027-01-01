/**
 * The only websites photos may come from. The client's next.config.ts has the
 * same list, so change both together. Never allow every website: a photo link
 * tells its owner the address of everyone who sees it.
 */
export const IMAGE_HOSTS = [
  "i.ibb.co", // imgbb, used by photo upload
  "i.postimg.cc",
  "images.unsplash.com",
  "images.pexels.com",
  "res.cloudinary.com",
  "lh3.googleusercontent.com", // Google profile photos
  "avatars.githubusercontent.com",
];

export const IMAGE_HOST_MESSAGE =
  "Use a photo link from imgbb, postimage, Unsplash, Pexels or Cloudinary.";

export function isAllowedImage(value: string) {
  if (value.length > 500 || !URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.protocol === "https:" &&
    IMAGE_HOSTS.includes(url.hostname) &&
    !url.port &&
    !url.username &&
    !url.password
  );
}
