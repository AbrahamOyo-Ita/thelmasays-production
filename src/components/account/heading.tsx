export function AccountHeading({ title, lead }: { title: string; lead?: React.ReactNode }) {
  return (
    <div className="mb-8">
      <p className="eyebrow text-grey-500">Your ThelmaSays account</p>
      <h1 className="mt-3 font-display text-[2rem] leading-tight tracking-[-0.02em]">{title}</h1>
      {lead && <p className="mt-2 text-grey-700">{lead}</p>}
    </div>
  );
}

export type Search = Record<string, string | string[] | undefined>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
