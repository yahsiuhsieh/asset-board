import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Building2, CalendarCheck, CalendarDays, ChartNoAxesCombined, FlaskConical, Info } from "lucide-react";
import type { ReactNode } from "react";
import { assetMarketValue, calculateMonthlyNetCashFlow, calculatePropertyEquity, calculateTotalNetWorth } from "@/lib/calculations";
import type { PortfolioScene } from "@/lib/portfolio-scenes";
import type { Asset, AssetType, RealEstateAsset } from "@/types/wealth";
import { OverviewAssetClasses, type OverviewClass } from "./OverviewAssetClasses";
import { PageHeader } from "@/components/layout/PageHeader";
import pageStyles from "@/components/layout/page-header.module.css";
import s from "./overview.module.css";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 8 });
const money = (n: number) => currency.format(n);
const signed = (n: number) => (n > 0 ? "+" : "") + money(n);
const labels: Record<AssetType, string> = { "real-estate": "Real estate", stock: "Stocks", crypto: "Crypto", car: "Vehicles", cash: "Cash" };

type OverviewProperty = RealEstateAsset & { scene: PortfolioScene | null };
type OverviewAsset = Exclude<Asset, RealEstateAsset> | OverviewProperty;

function PropertyCards({ properties, flow }: { properties: OverviewProperty[]; flow: number }) {
  const credits = [...new Set(properties.flatMap(p => p.scene ? [p.scene.credit] : []))];
  return <section className={s.propertySection}>
    <div className={s.heading}><div><h2>Properties <small>{properties.length}</small></h2>
      <p>{signed(flow)} estimated monthly cash flow</p></div>
      <Link href="/real-estate">Open portfolio <ArrowRight size={16}/></Link></div>
    <div className={s.houses}>{properties.map(p => {
      const src = p.scene?.src ?? p.coverPhoto?.signedUrl;
      const cashFlow = calculateMonthlyNetCashFlow(p);
      const href = "/real-estate/" + encodeURIComponent(p.id);
      return <article key={p.id} className={s.house}>
        <div className={s.identity}><div className={s.photo}>{src
          ? <Image src={src} alt="" fill unoptimized sizes="(max-width: 720px) 72px, 33vw"/>
          : <Building2 size={26} aria-hidden="true"/>}</div>
          <div className={s.address}><h3>{p.name}</h3><p>{p.address}</p></div></div>
        <dl className={s.pair}><div><dt>Equity</dt><dd>{money(calculatePropertyEquity(p))}</dd></div>
          <div><dt>Estimated monthly cash flow</dt><dd data-tone={Math.sign(cashFlow)}>{signed(cashFlow)}</dd></div></dl>
        <div className={s.actions}><Link href={href}><ChartNoAxesCombined size={16}/>Performance</Link>
          <Link href={href + "/monthly-review"}><CalendarCheck size={16}/>Monthly Review</Link></div>
      </article>;
    })}</div>
    {credits.length > 0 && <p className={s.credit}>Property imagery · {credits.join(" / ")}</p>}
  </section>;
}

function HoldingTable({ title, columns, rows, sample }: {
  title: string; columns: string[]; rows: { id: string; cells: ReactNode[] }[]; sample: boolean;
}) {
  return <section className={s.detail}><div className={s.heading}><div><h2>{title}</h2>
    <p>{rows.length} {rows.length === 1 ? "holding" : "holdings"}</p></div>
    {sample && <span className={s.sample}><FlaskConical size={15}/>Sample data</span>}</div>
    <div className={s.tableWrap}><table aria-label={title}><thead><tr>{columns.map(col => <th scope="col" key={col}>{col}</th>)}</tr></thead>
      <tbody>{rows.map(({ id, cells }) => <tr key={id}><th scope="row">{cells[0]}</th>
        {cells.slice(1).map((cell, i) => <td key={columns[i+1]}>{cell}</td>)}</tr>)}</tbody></table></div>
  </section>;
}

function OtherHoldings({ assets, type, sample }: { assets: Asset[]; type: AssetType; sample: boolean }) {
  if (type === "car") {
    return <HoldingTable title="Vehicles" sample={sample} columns={["Vehicle", "Market value", "Loan balance", "Equity"]}
      rows={assets.filter(a => a.type === "car").map(a => ({ id: a.id, cells: [a.name, money(a.value), money(a.loanBalance ?? 0), money(a.value - (a.loanBalance ?? 0))] }))}/>;
  }
  if (type === "cash") {
    return <HoldingTable title="Cash accounts" sample={sample} columns={["Account", "Institution", "Balance"]}
      rows={assets.filter(a => a.type === "cash").map(a => ({ id: a.id, cells: [a.name, a.institution, money(a.value)] }))}/>;
  }
  const securities = assets.filter(a => a.type === "stock" || a.type === "crypto");
  return <HoldingTable title={type === "stock" ? "Stock holdings" : "Crypto holdings"} sample={sample}
    columns={["Holding", type === "stock" ? "Shares" : "Units", sample ? "Sample price" : "Price", "Market value"]}
    rows={securities.map(a => ({ id: a.id, cells: [
      <span key={a.id}>{a.type === "stock" ? a.ticker : a.symbol}<small>{a.name}</small></span>,
      (a.type === "stock" ? a.shares : a.quantity).toLocaleString("en-US", { maximumFractionDigits: 8 }),
      price.format(a.currentPrice), money(a.value)
    ] }))}/>;
}

export function OverviewDashboard({ assets, sampleClasses }: { assets: OverviewAsset[]; sampleClasses: AssetType[] }) {
  const properties = assets.filter(a => a.type === "real-estate");
  const netWorth = calculateTotalNetWorth(assets);
  const gross = assets.reduce((sum, asset) => sum + assetMarketValue(asset), 0);
  const flow = properties.reduce((sum, p) => sum + calculateMonthlyNetCashFlow(p), 0);
  const onlyProperties = properties.length > 0 && properties.length === assets.length;
  const groups: OverviewClass[] = [];
  for (const type of Object.keys(labels) as AssetType[]) {
    const members = assets.filter(a => a.type === type);
    if (!members.length) continue;
    const value = members.reduce((sum, asset) => sum + assetMarketValue(asset), 0);
    const sample = sampleClasses.includes(type);
    groups.push({ type, label: labels[type], value: money(value), share: gross > 0 ? value / gross : 0,
      description: sample ? "Sample" : members.length + (type === "real-estate" ? (members.length === 1 ? " property" : " properties") : (members.length === 1 ? " holding" : " holdings")),
      panel: type === "real-estate" ? <PropertyCards properties={properties} flow={flow}/> : <OtherHoldings assets={members} type={type} sample={sample}/>
    });
  }
  groups.sort((a,b) => b.share - a.share);
  return <div className={`${pageStyles.frame} ${s.page}`}>
    <PageHeader title="Household overview" description={<p><CalendarDays size={16} aria-hidden="true"/>
      <span>As of {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
    </p>}/>
    <section className={s.hero} aria-label="Household balances"><div><p>Tracked net worth</p><strong className={s.big}>{money(netWorth)}</strong>
      <span className={s.scope}>{onlyProperties ? <Building2 size={16}/> : <Info size={16}/>}
        {onlyProperties ? (gross > 0 ? "Real estate · 100% of tracked assets" : "Real estate") : sampleClasses.length ? "Includes sample stocks, crypto and vehicles." : groups.length + " tracked asset classes"}</span></div>
      <dl className={s.balance}>{onlyProperties ? <>
        <div><dt>Real estate value</dt><dd>{money(gross)}</dd></div>
        <div><dt>Real estate equity</dt><dd>{money(netWorth)}</dd></div>
        <div><dt>Estimated monthly cash flow</dt><dd data-tone={Math.sign(flow)}>{signed(flow)}</dd></div></> : <>
        <div><dt>Total assets</dt><dd>{money(gross)}</dd></div><div><dt>Liabilities</dt><dd>{money(gross-netWorth)}</dd></div></>}</dl>
    </section>
    {!!groups.length ? <OverviewAssetClasses groups={groups}/> : <section className={s.detail}><h2>No tracked assets yet</h2><Link href="/real-estate">Open portfolio <ArrowRight size={16}/></Link></section>}
  </div>;
}
