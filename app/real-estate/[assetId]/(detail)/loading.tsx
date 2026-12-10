import s from "@/components/real-estate/detail.module.css";

export default function LoadingPropertySection() {
  return <div className={s.sectionLoading} role="status">Loading property details…</div>;
}
