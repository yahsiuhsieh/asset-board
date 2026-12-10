"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { ChevronDown, CornerDownRight, House, ListFilter, Pause, Pencil, Play, Plus, Receipt, Shield, Wrench, X, Zap } from "lucide-react";
import {
  createRealEstateTransactionRule, deactivateRealEstateTransactionRule,
  deleteRealEstateTransactionRule, reactivateRealEstateTransactionRule,
  updateRealEstateTransactionRule
} from "@/app/actions/real-estate";
import { expenseCategoryLabels } from "@/lib/real-estate-expenses";
import type { RealEstateTransactionRule as Rule } from "@/types/wealth";
import { ChoiceField } from "./PropertySettingsFields";
import fields from "./settings.module.css";
import { PageHeader } from "@/components/layout/PageHeader";
import pageStyles from "@/components/layout/page-header.module.css";
import s from "./rules.module.css";

type Property = { id: string; name: string };
type Filter = "All" | "Active" | "Inactive";
type RuleModal = { kind: "create" } | { kind: "edit" | "delete"; rule: Rule };
const categoryOptions = Object.entries(expenseCategoryLabels).map(([value, label]) => ({ value, label }));
const icons = { taxes: Receipt, insurance: Shield, maintenance: Wrench, hoa: House, utilities: Zap, other: Receipt };
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const idle = { status: "idle" as const, message: "" };

function RuleDialog({ modal, properties, onDismiss, onSaved }: {
  modal: RuleModal; properties: Property[]; onDismiss: () => void; onSaved: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const rule = modal.kind === "create" ? null : modal.rule;
  const deleting = modal.kind === "delete";
  const title = deleting ? "Delete rule?" : rule ? "Edit rule" : "New rule";

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    const opensKeyboard = !deleting && window.matchMedia("(pointer: coarse)").matches;
    const focusTarget = opensKeyboard ? "[data-touch-focus]" : "[data-initial-focus]";
    dialog?.querySelector<HTMLElement>(focusTarget)?.focus();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [deleting]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    if (!deleting && !data.get("assetId")) {
      setError("Choose an assigned property.");
      form.querySelector<HTMLButtonElement>('[aria-label^="Assigned property,"]')?.focus();
      return;
    }
    setError("");
    startTransition(async () => {
      try {
        if (deleting) {
          await deleteRealEstateTransactionRule(data);
        } else {
          const save = rule ? updateRealEstateTransactionRule : createRealEstateTransactionRule;
          const result = await save(idle, data);
          if (result.status !== "success") {
            setError(result.message);
            return;
          }
        }
        onSaved();
      } catch {
        setError("The change could not be confirmed. Check the rule and try again.");
      }
    });
  }

  return <dialog ref={ref} className={s.dialog} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!pending) onDismiss(); }}>
    <form onSubmit={submit} aria-busy={pending}>
      <div className={s.dialogHeader}>
        <h2 id={titleId}>{title}</h2>
        <button className={s.iconButton} type="button" aria-label="Close dialog" data-touch-focus disabled={pending} onClick={onDismiss}><X size={18}/></button>
      </div>
      {rule && <input type="hidden" name="ruleId" value={rule.id}/>}
      {deleting ? <p className={s.deletePrompt}>Permanently delete “{rule?.name}”? This action cannot be undone.</p> :
        <fieldset disabled={pending} className={s.inputs}>
          <label>Rule name<input data-initial-focus name="name" defaultValue={rule?.name} required/></label>
          <h3><ListFilter/> Match debit</h3>
          <div className={s.pair}>
            <label>Description contains<input name="containsText" defaultValue={rule?.containsText} required/></label>
            <label>Exact amount (USD)<input name="targetAmount" type="number" min="0.01" step="0.01" defaultValue={rule?.targetAmount.toFixed(2)} required/></label>
          </div>
          <h3><CornerDownRight/> Classify as</h3>
          <div className={s.pair + " " + fields.fields}>
            <ChoiceField name="assetId" label="Assigned property" placeholder="Choose property"
              initial={rule?.assignedAssetId ?? ""} options={properties.map(p => ({value: p.id, label: p.name}))}/>
            <ChoiceField name="category" label="Expense category" initial={rule?.category ?? "utilities"} options={categoryOptions}/>
          </div>
          <label>Transaction name (optional)<input name="setTransactionName" placeholder="Keep original name" defaultValue={rule?.setTransactionName ?? ""}/></label>
        </fieldset>}
      {error && <p className={s.error} role="alert">{error}</p>}
      <footer className={s.footer}>
        <button className={s.button} type="button" disabled={pending} onClick={onDismiss} data-initial-focus={deleting || undefined}>Cancel</button>
        <button className={deleting ? s.destructive : s.primary} type="submit" disabled={pending}>
          {pending ? (deleting ? "Deleting…" : "Saving…") : deleting ? "Delete rule" : rule ? "Save changes" : "Create rule"}
        </button>
      </footer>
    </form>
  </dialog>;
}

function RuleDetails({ rule, property, showModal, onStatusChange }: {
  rule: Rule; property: string; showModal: (modal: RuleModal) => void; onStatusChange: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  function toggleStatus() {
    const data = new FormData();
    data.set("ruleId", rule.id);
    setError("");
    startTransition(async () => {
      try {
        const change = rule.isActive ? deactivateRealEstateTransactionRule : reactivateRealEstateTransactionRule;
        await change(data);
        onStatusChange();
      } catch {
        setError("The status change could not be confirmed. Check the rule and try again.");
      }
    });
  }
  return <div className={s.details}>
    <div className={s.flow}>
      <section>
        <h3><ListFilter/> Match debit</h3>
        <dl><div><dt>Description contains</dt><dd><code>{rule.containsText}</code></dd></div>
          <div><dt>Exact amount</dt><dd>{currency.format(rule.targetAmount)}</dd></div></dl>
      </section>
      <section>
        <h3><CornerDownRight/> Classify as</h3>
        <dl><div><dt>Property</dt><dd>{property}</dd></div>
          <div><dt>Expense category</dt><dd>{expenseCategoryLabels[rule.category]}</dd></div>
          <div><dt>Transaction name</dt><dd>{rule.setTransactionName || "Keep original name"}</dd></div></dl>
      </section>
    </div>
    <div className={s.actions}>
      <button className={s.button} disabled={pending} onClick={() => showModal({kind:"edit", rule})}><Pencil/> Edit rule</button>
      <button className={s.quiet} disabled={pending} onClick={toggleStatus}>{rule.isActive ? <Pause/> : <Play/>}
        {pending ? "Updating…" : rule.isActive ? "Disable" : "Reactivate"}</button>
      <button className={s.delete} disabled={pending} onClick={() => showModal({kind:"delete", rule})}>Delete rule</button>
    </div>
    {error && <p className={s.error} role="alert">{error}</p>}
  </div>;
}

export function TransactionRulesPage({properties, rules}: {properties: Property[]; rules: Rule[]}) {
  const [filter, setFilter] = useState<Filter>("All");
  const [selected, setSelected] = useState<string | null>(rules[0]?.id ?? null);
  const [modal, setModal] = useState<RuleModal | null>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  const filterBar = useRef<HTMLDivElement>(null);
  const propertyNames = new Map(properties.map(p => [p.id, p.name]));
  const visible = rules.filter(rule => filter === "All" || rule.isActive === (filter === "Active"));
  function finishDialog() {
    if (modal?.kind === "create") setFilter("All");
    if (modal?.kind === "delete") {
      setSelected(null);
      requestAnimationFrame(() => newButton.current?.focus());
    }
    setModal(null);
  }
  return <div className={`${pageStyles.frame} ${s.page}`} data-testid="transaction-rules-page">
    <PageHeader
      title="Transaction rules"
      description={<p>Classify matching bank debits during sync and monthly review.</p>}
      actions={<button ref={newButton} className={s.primary} aria-haspopup="dialog" onClick={() => setModal({kind:"create"})}><Plus/> New rule</button>}
    />
    <section className={s.panel} aria-label="Saved rules">
      <div className={s.toolbar}>
        <h2>Saved rules</h2>
        <div ref={filterBar} role="group" aria-label="Rule status" className={s.filters}>
          {(["All","Active","Inactive"] as const).map(option =>
            <button key={option} aria-pressed={filter === option} onClick={() => setFilter(option)}>{option}</button>)}
        </div>
      </div>
      {visible.map(rule => {
        const open = selected === rule.id;
        const property = rule.assignedAssetId ? propertyNames.get(rule.assignedAssetId) ?? "Property unavailable" : "Current review property";
        const Icon = icons[rule.category] ?? Receipt;
        return <article key={rule.id} className={s.rule}>
          <button className={s.row} aria-expanded={open} aria-controls={open ? "detail-" + rule.id : undefined}
            onClick={() => setSelected(open ? null : rule.id)}>
            <span className={s.entry}><span className={s.tile}><Icon/></span><span>
              <strong>{rule.name}</strong><small>{expenseCategoryLabels[rule.category]}<span className={s.phoneProperty}> · {property}</span></small>
            </span></span>
            <span className={s.property}><House/>{property}</span>
            <span className={s.status} data-active={rule.isActive}>{rule.isActive ? "Active" : "Inactive"}</span>
            <ChevronDown className={s.chevron}/>
          </button>
          {open && <div id={"detail-" + rule.id}><RuleDetails rule={rule} property={property} showModal={setModal}
            onStatusChange={() => { if (filter !== "All") filterBar.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus(); }}/></div>}
        </article>;
      })}
      {!visible.length && <p className={s.empty}>{filter === "All" ? "No transaction rules yet." : `No ${filter.toLowerCase()} rules.`}</p>}
    </section>
    {modal && <RuleDialog modal={modal} properties={properties} onDismiss={() => setModal(null)} onSaved={finishDialog}/>}
  </div>;
}
