export default function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="divide-y divide-navy-100 rounded-2xl border border-navy-100 bg-white">
      {items.map((f) => (
        <details key={f.q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-navy-950">
            {f.q}
            <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-navy-50 text-navy-600 transition group-open:rotate-45">+</span>
          </summary>
          <p className="mt-3 leading-relaxed text-navy-600">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
