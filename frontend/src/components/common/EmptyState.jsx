import { Inbox } from 'lucide-react';

export default function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
}) {
  return (
    <section
      className="mx-auto flex w-full max-w-2xl flex-col items-center rounded-2xl border border-[#e3ebe5] bg-white px-6 py-10 text-center shadow-sm sm:px-8"
      role="status"
    >
      <span className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-[#eaf5ee] text-[#176345]">
        <Icon aria-hidden="true" className="h-6 w-6" />
      </span>
      <h2 className="m-0 text-lg font-semibold tracking-tight text-[#18372e]">{title}</h2>
      <p className="mb-0 mt-2 max-w-lg text-sm leading-6 text-[#71817a]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </section>
  );
}
