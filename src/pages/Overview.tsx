import {
  BarChart,
  Bar,
  Tooltip,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  ResponsiveContainer,
} from "recharts";
import { Link, useNavigate } from "react-router-dom";
import { Info } from "lucide-react";
import { stats, model, types, codes, NA } from "../services/selectors";
import { count, qualified } from "../services/metadataProcessor";
import type { ImportResult } from "../types";
type Point = { name: string; value: number; url: string; fill: string };
const colors = [
  "#396be3",
  "#169789",
  "#8565d4",
  "#da9134",
  "#529dc9",
  "#bf6077",
  "#789559",
  "#6382ae",
];
function url(key: string, value: string, columns = false) {
  return (
    (columns ? "/columns?" : "/catalog?") +
    new URLSearchParams({ [key]: value })
  );
}
function distribution(values: string[], key: string) {
  return [...Map.groupBy(values, (x) => x)]
    .map(([name, g], i) => ({
      name,
      value: g.length,
      url: url(key, name, key === "type"),
      fill: colors[i % colors.length],
    }))
    .sort((a, b) => b.value - a.value);
}
function Chart({
  title,
  data,
  pie = false,
}: {
  title: string;
  data: Point[];
  pie?: boolean;
}) {
  const nav = useNavigate();
  return (
    <section>
      <h2>{title}</h2>
      {!data.length ? (
        <p>Insufficient metadata for this chart.</p>
      ) : (
        <>
          <ResponsiveContainer
            width="100%"
            height={Math.max(210, Math.min(data.length, 10) * 30)}
          >
            {pie ? (
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="48%"
                  outerRadius="84%"
                  isAnimationActive={false}
                  onClick={(_, i) => nav(data[i].url)}
                  cursor="pointer"
                />
                <Tooltip />
              </PieChart>
            ) : (
              <BarChart layout="vertical" data={data.slice(0, 20)}>
                <XAxis type="number" allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={125}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(x) => String(x).slice(0, 19)}
                />
                <Tooltip />
                <Bar
                  dataKey="value"
                  isAnimationActive={false}
                  cursor="pointer"
                  onClick={(_, i) => nav(data[i].url)}
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
          <div className="tools legend">
            {data.map((x) => (
              <Link key={x.url} to={x.url}>
                <b style={{ color: x.fill }}>●</b> {x.name} · {x.value}
              </Link>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
export function Overview({ d }: { d: ImportResult }) {
  const t = d.tables,
    m = model(d),
    numbers = stats(d);
  const cards = [
    ["Schemas", "/catalog"],
    ["Unique tables", "/catalog"],
    ["Unique columns", "/columns"],
    ["Spatial tables", "/catalog?spatial=Spatial"],
    ["Non-spatial tables", "/catalog?spatial=Non-spatial"],
    ["Geometry types", "/catalog?hasGeometry=yes"],
    ["Distinct SRIDs", "/catalog?hasSRID=yes"],
    ["Metadata completeness", "/catalog?complete=yes"],
    ["Import issues", "/import"],
  ];
  const typesList = distribution(
      m.columns.map((x) => x.c.dataType || NA),
      "type",
    ),
    top = typesList.slice(0, 8);
  if (typesList.length > 8)
    top.push({
      name: "Other",
      value: typesList.slice(8).reduce((a, x) => a + x.value, 0),
      url: url("other", top.map((x) => x.name).join("|"), true),
      fill: colors[0],
    });
  const dates = t.flatMap((x) =>
    [x.createdAt, x.updatedAt].flatMap((v) => (v ? [v.slice(0, 10)] : [])),
  );
  return (
    <>
      <div className="heading">
        <div>
          <h1>Overview</h1>
          <p>
            {d.fileName} · {d.sheetName}
          </p>
        </div>
        <span
          className="row"
          tabIndex={0}
          title="Metadata counts only. These do not represent database records."
        >
          <Info /> Metadata counts
        </span>
      </div>
      <div className="cards stats">
        {Object.values(numbers).map((v, i) => (
          <Link
            className="box"
            key={i}
            to={cards[i][1]}
            title={
              i === 7
                ? "Tables with column information, both valid dates and, if spatial, geometry column, type and SRID, divided by all tables"
                : undefined
            }
          >
            {cards[i][0]}
            {i === 7 ? " ⓘ" : ""}
            <h1>{v.toLocaleString()}</h1>
          </Link>
        ))}
      </div>
      <div className="cards charts">
        <Chart
          title="Tables per schema"
          data={distribution(
            t.map((x) => x.schemaName.trim()),
            "schema",
          )}
        />
        <Chart
          pie
          title="Geometry types"
          data={distribution(t.flatMap(types), "geometryType")}
        />
        <Chart
          title="SRID distribution"
          data={distribution(t.flatMap(codes), "SRID")}
        />
        <Chart title="Column data types" data={top} />
        <Chart
          title="Top tables by column count"
          data={t
            .map((x) => ({
              name: qualified(x),
              value: count(x),
              url: url("id", x.id),
              fill: colors[0],
            }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 10)}
        />
        <Chart
          title="Created and updated events"
          data={
            dates.length < 2
              ? []
              : distribution(dates, "date").sort((a, b) =>
                  a.name.localeCompare(b.name),
                )
          }
        />
      </div>
    </>
  );
}
