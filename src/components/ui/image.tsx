import { getImageProps, type ImageProps } from "next/image";
import { preload } from "react-dom";

/**
 * D-075 (NFR-PERF-02): `next/image` for Server Components, without its client runtime (about 6 KB a page).
 * Same props, same optimised `/_next/image` srcset. `priority` still preloads the image at high priority, as
 * `next/image` does, so the hero stays the LCP element. Client components that need `onLoad` keep `next/image`.
 */
export default function Image(props: ImageProps) {
  const { props: img } = getImageProps(props);
  if (props.priority && typeof img.src === "string") {
    preload(img.src, { as: "image", imageSrcSet: img.srcSet, imageSizes: img.sizes, fetchPriority: "high" });
  }
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- the props come from getImageProps, alt included
  return <img {...img} />;
}
