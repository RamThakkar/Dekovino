import { useOverview, type AttentionItem, type OverviewMetric } from "@dekovino/api-client"
import { QueryState, useApi } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import type { ModuleId } from "./navigation"

interface Destination { section: ModuleId; icon: string }

// Where each metric and attention item leads. The keys come from the API (Overview:Metrics in
// appsettings); a key this screen doesn't know yet still shows, just without a link.
const metricLinks: Record<string, Destination> = {
  "orders-awaiting": { section: "orders", icon: "ShoppingBag" },
  "orders-overdue": { section: "orders", icon: "Clock3" },
  "open-enquiries": { section: "enquiries", icon: "MessageSquareText" },
  "open-design-requests": { section: "designs", icon: "ScanEye" },
  "dealers-pending-activation": { section: "dealers", icon: "Store" },
  "clients-pending-activation": { section: "clients", icon: "UsersRound" },
}

const attentionLinks: Record<string, Destination> = {
  order: { section: "orders", icon: "Clock3" },
  enquiry: { section: "enquiries", icon: "MessageSquareText" },
  "design-request": { section: "designs", icon: "ScanEye" },
}

const setupLinks: { title: string; text: string; id: ModuleId; icon: string }[] = [
  { title: "Product catalogue", text: "Designs, finishes and imagery", id: "products", icon: "PanelsTopLeft" },
  { title: "People and access", text: "Clients, Dealers and Designers", id: "clients", icon: "UsersRound" },
  { title: "Offers and packages", text: "Promotions and premium service prices", id: "offers", icon: "BadgePercent" },
]

const since = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" })

function MetricCard({ metric, go }: { metric: OverviewMetric; go: (id: ModuleId) => void }) {
  const link = metricLinks[metric.key]
  return <Card className="metric-card" data-metric={metric.key}>
    <CardHeader><CardDescription>{metric.label}</CardDescription><CardAction><LocalIcon name={link?.icon ?? "LayoutDashboard"} size={19} /></CardAction></CardHeader>
    <CardContent><p className="metric-value">{metric.value.toString().padStart(2, "0")}</p></CardContent>
    {link && <CardFooter><Button variant="link" aria-label={`View details: ${metric.label}`} onClick={() => go(link.section)}>View details <LocalIcon name="ArrowRight" size={16} data-icon="inline-end" /></Button></CardFooter>}
  </Card>
}

function AttentionRow({ item, go }: { item: AttentionItem; go: (id: ModuleId) => void }) {
  const link = attentionLinks[item.kind]
  return <button type="button" disabled={!link} onClick={() => link && go(link.section)}>
    <span className="attention-mark"><LocalIcon name={link?.icon ?? "Bell"} size={18} /></span>
    <span><strong>{item.title}</strong><small>{item.code} · {item.reason} · since {since.format(new Date(item.sinceUtc))}</small></span>
    <Badge variant="outline">Review</Badge>
  </button>
}

/** The Super Admin overview from GET /api/overview: live counts and what needs attention. */
export function OverviewContent({ go }: { go: (id: ModuleId) => void }) {
  const { overview } = useApi()
  const query = useOverview(overview)

  return <QueryState query={query} label="the overview">{data => <>
    <div className="metric-grid">{data.metrics.map(metric => <MetricCard key={metric.key} metric={metric} go={go} />)}</div>
    <div className="overview-grid">
      <Card><CardHeader><CardTitle>Needs attention</CardTitle><CardDescription>Follow up on overdue work and open requests.</CardDescription></CardHeader>
        <CardContent className="attention-list">{data.attention.length
          ? data.attention.map(item => <AttentionRow key={`${item.kind}-${item.id}`} item={item} go={go} />)
          : <p className="attention-empty">Nothing needs attention right now.</p>}</CardContent></Card>
      <Card><CardHeader><CardTitle>Manage the platform</CardTitle><CardDescription>Keep catalogues, access and offers up to date.</CardDescription></CardHeader>
        <CardContent className="setup-links">{setupLinks.map(item => <button key={item.id} onClick={() => go(item.id)}><LocalIcon name={item.icon} size={20} /><span><strong>{item.title}</strong><small>{item.text}</small></span><LocalIcon name="ArrowUpRight" size={17} /></button>)}</CardContent></Card>
    </div>
  </>}</QueryState>
}
