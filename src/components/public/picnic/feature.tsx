import Image from "@/components/ui/image";
import { ButtonLink } from "@/components/ui/button";
import { picnic } from "@/content/vision-board-picnic";
import { formatNaira } from "@/lib/money";

/** True until the picnic day is over (Lagos). Pages show the feature card only while it is upcoming. */
export function picnicUpcoming(now = new Date()): boolean {
  return now < picnic.endsAt;
}

/**
 * The picnic as a "Next up" card: the flyer taped at an angle, the facts, one action (D-065).
 * Used on the home page and on HerHaven. `headingLevel` keeps each page's heading order.
 */
export function PicnicFeature({ headingLevel = 2, id = "picnic-feature-title" }: { headingLevel?: 2 | 3; id?: string }) {
  const H = `h${headingLevel}` as const;
  const price = formatNaira(BigInt(picnic.priceKobo));
  return (
    <div className="picnic-feature relative grid items-center gap-8 overflow-hidden rounded-media bg-pink-50 p-6 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-10 md:p-10">
      <div aria-hidden="true" className="picnic-feature-strip" />
      <div className="relative mx-auto w-40 rotate-[-4deg] rounded-input bg-white p-1.5 shadow-overlay md:w-36">
        <span className="picnic-tape picnic-tape-mini" />
        <Image src={picnic.flyer.src} alt="" width={picnic.flyer.width} height={picnic.flyer.height} sizes="10rem" className="block h-auto w-full rounded-[4px]" />
      </div>
      <div>
        <p className="text-small font-medium text-burgundy-700">Next up at HerHaven</p>
        <H id={id} className="mt-2 text-h2 text-grey-950">
          Vision Board <em className="serif-em">Picnic.</em>
        </H>
        <p className="tabular mt-3 text-grey-700">
          {picnic.dayLong}. {picnic.venue}, {picnic.city}. {price} per person.
        </p>
      </div>
      <ButtonLink href={picnic.path} size="lg" arrow className="justify-self-start md:justify-self-end">
        Save my spot
      </ButtonLink>
    </div>
  );
}
