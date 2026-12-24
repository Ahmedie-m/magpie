import { Muted, PageHeader } from './PageHeader';

export function Placeholder({ title, detail }: { title: string; detail: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="page-body">
        <Muted>{detail}</Muted>
      </div>
    </>
  );
}
