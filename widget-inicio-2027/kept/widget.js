// Widget Início 2027: saudação, 3 prioridades do dia e copos de água.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, design: "rounded", ...FULL } }; };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);

const { ground, well, ink, gray, muted, t, second, root } = system({
  ground: { light: "#FFF6DF", dark: "#2A1D24" }, well: { light: "#F8E3D2", dark: "#3A2832" },
  ink: { light: "#3F2A35", dark: "#F7E9EE" }, gray: { light: "#3F2A35B3", dark: "#F7E9EEB3" },
  accent: { light: "#B83A64", dark: "#F4A3BE" }, muted: { light: "#3F2A359E", dark: "#F7E9EE8C" } });
const ACC = { light: "#B83A64", dark: "#F4A3BE" }, WATER = { light: "#2B6FA8", dark: "#8CC8F0" };
const NAME = "Lívia", DEFAULT = ["Lectio divina", "Estudar Direito", "Treino"], LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
const prios = ctx => { const l = String(settingsOf(ctx).habits || "").split(",").map(x => x.trim()).filter(Boolean).slice(0, 3); return l.length ? l : DEFAULT; };
const goalOf = ctx => Math.min(20, Math.max(1, Math.round(+settingsOf(ctx).dailyGoal) || 8));
const hourOf = ctx => +formatOf("en-US", { timeZone: ctx.timeZone, hour: "numeric", hourCycle: "h23" }).format(ctx.now);
const greet = ctx => { const h = hourOf(ctx); return h >= 5 && h < 12 ? "Bom dia" : h >= 12 && h < 18 ? "Boa tarde" : "Boa noite"; };
const todayOf = ctx => dayOf(ctx.now, ctx.timeZone);
const entry = (ctx, day) => ctx.state.days?.[day] ?? { d: [], w: 0 };
const doneOf = (ctx, day) => { const e = entry(ctx, day); return prios(ctx).filter(n => e.d.includes(n)); };
const score = (ctx, day) => { const p = prios(ctx).length; return Math.min(1, (doneOf(ctx, day).length / p + Math.min(entry(ctx, day).w / goalOf(ctx), 1)) / 2); };
const touch = ctx => { const s = ctx.state, day = todayOf(ctx); s.days ??= {}; s.days[day] ??= { d: [], w: 0 };
  for (const k of Object.keys(s.days)) if (+k < day - 20) delete s.days[k]; return s.days[day]; };

const head = (ctx, big, date) => VStack({ align: "leading", spacing: 2, ...LEFT }, second(greet(ctx), 15), t(NAME, big, "bold", { accentable: true, color: ACC }),
  date ? second(sayDay(todayOf(ctx), ctx.locale, date === "long" ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short", day: "numeric", month: "short" }), 15, { padding: { top: 2 } }) : null);
const stepper = (ctx, wide) => { const w = entry(ctx, todayOf(ctx)).w, goal = goalOf(ctx);
  return HStack({ spacing: 6, align: "center", ...(wide ? { frameAlign: "trailing" } : LEFT) },
    Button({ action: "water", args: { by: -1 } }, Icon("minus", { font: 17, color: ink, width: 32, height: 32, background: well, clip: "circle", label: "Menos um copo" })),
    t(w + "/" + goal, 15, "semibold", { color: WATER, contentTransition: "numericText", monospacedDigit: true, minWidth: 32, textAlign: "center", privacy: true }),
    Button({ action: "water", args: { by: 1 } }, Icon("plus", { font: 17, weight: "semibold", color: ground, width: 36, height: 36, background: WATER, clip: "circle", label: "Mais um copo" }))); };
const tick = (ctx, name, h, word) => { const on = doneOf(ctx, todayOf(ctx)).includes(name);
  return Button({ action: "tick", args: { name } }, HStack({ spacing: 12, align: "center", height: h, ...LEFT },
    Icon(on ? "check-circle" : "circle", { font: 20, style: on ? "fill" : undefined, color: on ? ACC : gray, label: on ? "Concluída" : "Aberta" }),
    t(name, 15, on ? "regular" : "semibold", { color: on ? muted : ink, lineLimit: 2, ...LEFT }),
    word ? t(on ? "Feita" : "A fazer", 13, on ? "semibold" : "regular", { color: on ? ACC : muted, fixedSize: true }) : null)); };
const rows = (ctx, h, word) => VStack({ spacing: 0, ...LEFT }, prios(ctx).map(n => tick(ctx, n, h, word)));
const drops = (ctx, cell = 26) => { const goal = goalOf(ctx), w = entry(ctx, todayOf(ctx)).w, cols = Math.min(goal, 10), rws = Math.ceil(goal / cols);
  return Dots({ data: Array.from({ length: goal }, (_, i) => (i < w ? 1 : 0)), columns: cols, shape: "circle", gap: 0.35, color: WATER, width: cols * cell, height: rws * cell, frameAlign: "leading" }); };
const waterBlock = ctx => VStack({ align: "leading", spacing: 8, ...LEFT }, HStack({ spacing: 8, ...LEFT }, second("Água de hoje", 15, LEFT), stepper(ctx, true)), drops(ctx));
const prioBlock = (ctx, h) => VStack({ align: "leading", spacing: 8, ...LEFT }, second(doneOf(ctx, todayOf(ctx)).length + " de " + prios(ctx).length + " prioridades", 15, { contentTransition: "numericText" }), rows(ctx, h, true));
const ring = (ctx, d) => { const sc = score(ctx, todayOf(ctx));
  return ZStack({ width: d, height: d, label: "Índice do dia: " + Math.round(sc * 100) + "%" }, Circle({ stroke: { color: ink, opacity: 0.15 }, lineWidth: 10, width: d - 10, height: d - 10 }),
    Circle({ stroke: ACC, lineWidth: 10, lineCap: "round", trim: [0, Math.max(sc, 0.001)], rotation: -90, width: d - 10, height: d - 10, accentable: true }),
    t(Math.round(sc * 100) + "%", 17, "bold", { contentTransition: "numericText" })); };
const week = (ctx, h) => { const today = todayOf(ctx), days = weekOf(today, 0), bw = 22;
  return VStack({ align: "leading", spacing: 8, ...LEFT }, second("Esta semana", 15),
    ZStack({ label: "Esta semana: " + days.filter(d => d <= today && score(ctx, d) > 0).length + " de 7 dias com progresso", ...LEFT }, HStack({ spacing: 0, height: h + 20, align: "bottom", ...LEFT }, days.map(d => VStack({ spacing: 4, maxWidth: "infinity", align: "center" },
      ZStack({ align: "bottom", width: bw, height: h }, Capsule({ fill: d <= today && score(ctx, d) > 0 ? ACC : { color: ink, opacity: 0.15 }, width: bw, height: Math.max(bw, (d <= today ? score(ctx, d) : 0) * h) })),
      t(sayDay(d, ctx.locale, { weekday: "narrow" }), 13, d === today ? "bold" : "regular", { color: d === today ? ink : muted })))))); };

widget = {
  layout: 2,
  initialState: { days: {} },
  refreshMinutes: 720,
  settings: {
    habits: { title: "Prioridades", type: "text", default: "Lectio divina, Estudar Direito, Treino" },
    dailyGoal: { title: "Meta de copos", type: "number", min: 1, max: 20, step: 1, default: 8 },
  },
  timeline(ctx) { const out = [];
    for (let i = 0; i < 4; i++) for (const h of [0, 5, 12, 18]) { const at = new Date(new Date(ctx.now).getFullYear(), new Date(ctx.now).getMonth(), new Date(ctx.now).getDate() + i, h, 0, 5).getTime(); if (at > ctx.now) out.push({ at, state: {} }); }
    return out.slice(0, 12); },
  actions: {
    async tick(ctx, a) { const e = touch(ctx); e.d = e.d.includes(a.name) ? e.d.filter(n => n !== a.name) : [...e.d, a.name]; },
    async water(ctx, a) { const e = touch(ctx); e.w = Math.max(0, Math.min(40, e.w + (a?.by ?? 1))); },
  },
  leftOut: { small: ["tick"] },
  lockScreen: {
    circular: ctx => Gauge({ value: Math.min(entry(ctx, todayOf(ctx)).w, goalOf(ctx)), min: 0, max: goalOf(ctx), valueLabel: String(entry(ctx, todayOf(ctx)).w), label: "Copos", style: "circularCapacity" }),
    rectangular: ctx => VStack({ align: "leading", spacing: 0, ...LEFT },
      Text(greet(ctx) + ", " + NAME, { font: 15, weight: "semibold", lineLimit: 1 }),
      Text(doneOf(ctx, todayOf(ctx)).length + " de " + prios(ctx).length + " prioridades", { font: 15, lineLimit: 1 }),
      Text(entry(ctx, todayOf(ctx)).w + " de " + goalOf(ctx) + " copos", { font: 15, lineLimit: 1 })),
    inline: ctx => Text("Hoje " + doneOf(ctx, todayOf(ctx)).length + "/" + prios(ctx).length + " · " + entry(ctx, todayOf(ctx)).w + "/" + goalOf(ctx) + " copos", { lineLimit: 1 }),
  },
  control: ctx => ({ title: "Mais um copo", value: entry(ctx, todayOf(ctx)).w + " de " + goalOf(ctx), icon: "drop", action: "water", args: { by: 1 } }),
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family;
    if (f === "small") return VStack({ ...root, align: "leading", spacing: 4 }, head(ctx, 28, false),
      second(doneOf(ctx, todayOf(ctx)).length + " de " + prios(ctx).length + " feitas", 13, { contentTransition: "numericText" }), Spacer({ minLength: 0 }), stepper(ctx, false));
    if (f === "medium") return HStack({ ...root, spacing: 12, align: "top" },
      VStack({ align: "leading", spacing: 6, width: 120 }, head(ctx, 28, false), Progress({ value: Math.min(entry(ctx, todayOf(ctx)).w, goalOf(ctx)), total: goalOf(ctx), style: "linear", tint: WATER }), Spacer({ minLength: 0 }), stepper(ctx, false)),
      VStack({ spacing: 0, ...LEFT }, rows(ctx, 40)));
    if (f === "extraWide") return HStack({ ...root, spacing: 32, align: "top" },
      VStack({ align: "leading", spacing: 16, maxWidth: "infinity", maxHeight: "infinity" }, HStack({ spacing: 12, ...LEFT }, head(ctx, 34, "long"), ring(ctx, 84)), Spacer({ minLength: 0 }), waterBlock(ctx)),
      VStack({ align: "leading", spacing: 16, maxWidth: "infinity", maxHeight: "infinity" }, prioBlock(ctx, 44), Spacer({ minLength: 0 }), week(ctx, 48)));
    const xl = f === "extraLarge";
    return VStack({ ...root, spacing: xl ? 16 : 10, align: "leading" }, xl ? HStack({ spacing: 12, ...LEFT }, head(ctx, 34, "long"), ring(ctx, 84)) : head(ctx, 34, false), prioBlock(ctx, xl ? 48 : 36), xl ? Spacer({ minLength: 0 }) : null,
      waterBlock(ctx), xl ? week(ctx, 56) : null);
  },
};
