import { useEffect, useMemo, useRef, useState } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────
type ExamDetails = {
  institution: string; examName: string; date: string;
  session: "FN" | "AN" | "EVENING"; chiefSuperintendent: string;
};
type Student = { admissionNo: string; name: string };
type ClassData = { id: string; name: string; color: string; students: Student[] };
type Divider = { after: number; type: "row" | "col"; label?: string };
type Hall = {
  id: string; name: string; rows: number; cols: number;
  disabled: string[]; seatsPerBench: 1 | 2;
  assignedClasses: string[]; dividers: Divider[];
};
type SeatAssignment = {
  row: number; col: number; classId: string; className: string;
  admissionNo: string; studentName: string; color: string;
};
type HallArrangement = {
  hallId: string; hallName: string; seats: (SeatAssignment | null)[][];
  totalAssigned: number; classBreakdown: Record<string, number>;
};
type ViewOptions = {
  showAdmNo: boolean; showName: boolean; showClass: boolean;
  showSeat: boolean; compact: boolean;
};
type PrintLayout = "seat-chart" | "class-type";

// ─── Constants ────────────────────────────────────────────────────────────────
const CLASS_COLORS = [
  "#6366f1","#ec4899","#14b8a6","#f59e0b","#ef4444",
  "#8b5cf6","#06b6d4","#84cc16","#f97316","#0ea5e9",
  "#10b981","#d946ef","#eab308","#22c55e","#3b82f6",
];
const uid = () => Math.random().toString(36).slice(2, 9);

const genStudents = (prefix: string, count: number, start = 1): Student[] =>
  Array.from({ length: count }, (_, i) => ({
    admissionNo: `${prefix}${String(start + i).padStart(4, "0")}`,
    name: ["Arjun Kumar","Priya Sharma","Rahul Verma","Ananya Patel","Vikram Singh",
           "Sneha Reddy","Karthik Nair","Divya Menon","Aditya Roy","Kavya Das"][i % 10] + " " + (start + i),
  }));

const mkHall = (name: string, rows: number, cols: number, dis: string[] = []): Hall => ({
  id: uid(), name, rows, cols, disabled: dis, seatsPerBench: 1, assignedClasses: [], dividers: [],
});

const sampleClasses: ClassData[] = [
  { id: uid(), name: "CSE-A", color: CLASS_COLORS[0], students: genStudents("CS23", 32) },
  { id: uid(), name: "ECE-B", color: CLASS_COLORS[1], students: genStudents("EC23", 28) },
  { id: uid(), name: "MECH",  color: CLASS_COLORS[2], students: genStudents("ME23", 26) },
  { id: uid(), name: "IT",    color: CLASS_COLORS[3], students: genStudents("IT23", 24) },
];
const sampleHalls: Hall[] = [
  mkHall("Hall-101 (Main Block)", 6, 6),
  mkHall("Hall-102 (Main Block)", 6, 6),
  mkHall("Hall-201 (Auditorium)", 8, 8, ["0-0","0-7","7-0","7-7"]),
];
const defaultView: ViewOptions = { showAdmNo: true, showName: true, showClass: true, showSeat: true, compact: false };

// ─── Toggle Component ─────────────────────────────────────────────────────────
function Toggle({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button onClick={onToggle} className={`flex w-full items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] transition select-none ${on ? "border-violet-500/50 bg-violet-500/10 text-violet-200" : "border-zinc-800 bg-zinc-900 text-zinc-500 hover:text-zinc-300"}`}>
      <span className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${on ? "border-violet-400 bg-violet-500" : "border-zinc-700"}`}>
        {on && <svg width="8" height="8" viewBox="0 0 10 10" fill="none"><path d="M2 5l2.5 2.5L8 3" stroke="white" strokeWidth="1.5"/></svg>}
      </span>
      {label}
    </button>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function App() {
  const [step, setStep] = useState<"setup" | "classes" | "halls" | "generate" | "print">("setup");
  const [exam, setExam] = useState<ExamDetails>(() => {
    try { return JSON.parse(localStorage.getItem("esp-exam-v3") || "null") || { institution: "National Institute of Technology", examName: "End Semester Examination - November 2026", date: new Date().toISOString().slice(0,10), session: "FN", chiefSuperintendent: "Dr. A. Kumar" }; }
    catch { return { institution: "National Institute of Technology", examName: "End Semester Examination - November 2026", date: new Date().toISOString().slice(0,10), session: "FN", chiefSuperintendent: "Dr. A. Kumar" }; }
  });
  const [classes, setClasses] = useState<ClassData[]>(() => {
    try { return JSON.parse(localStorage.getItem("esp-classes-v3") || "null") || sampleClasses; } catch { return sampleClasses; }
  });
  const [halls, setHalls] = useState<Hall[]>(() => {
    try {
      const h = JSON.parse(localStorage.getItem("esp-halls-v3") || "null");
      if (h) return h.map((hall: Partial<Hall> & { id: string; name: string; rows: number; cols: number; disabled: string[]; seatsPerBench: 1|2 }) => ({
        ...hall, assignedClasses: hall.assignedClasses ?? [], dividers: hall.dividers ?? []
      }));
      return sampleHalls;
    } catch { return sampleHalls; }
  });

  const [arrangements, setArrangements] = useState<HallArrangement[]>([]);
  const [printHall, setPrintHall] = useState("all");
  const [printLayout, setPrintLayout] = useState<PrintLayout>("seat-chart");
  const [hiddenPrintClasses, setHiddenPrintClasses] = useState<Set<string>>(new Set());
  const [gridEditorId, setGridEditorId] = useState<string|null>(null);
  const [selectedClass, setSelectedClass] = useState(() => sampleClasses[0]?.id || "");
  const [viewOpts, setViewOpts] = useState<ViewOptions>(defaultView);
  const [activeHallTab, setActiveHallTab] = useState<Record<string, "seats"|"classes"|"dividers">>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const studentFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { localStorage.setItem("esp-exam-v3", JSON.stringify(exam)); }, [exam]);
  useEffect(() => { localStorage.setItem("esp-classes-v3", JSON.stringify(classes)); }, [classes]);
  useEffect(() => { localStorage.setItem("esp-halls-v3", JSON.stringify(halls)); }, [halls]);

  const totals = useMemo(() => {
    const totalStudents = classes.reduce((s, c) => s + c.students.length, 0);
    const totalCapacity = halls.reduce((s, h) => s + h.rows * h.cols - h.disabled.length, 0);
    return { totalStudents, totalCapacity, utilization: totalCapacity ? Math.round((totalStudents / totalCapacity) * 100) : 0 };
  }, [classes, halls]);

  const hallTab = (id: string) => activeHallTab[id] || "seats";
  const setHallTab = (id: string, tab: "seats"|"classes"|"dividers") =>
    setActiveHallTab(prev => ({ ...prev, [id]: tab }));

  const togglePrintClass = (classId: string) => {
    setHiddenPrintClasses(prev => {
      const next = new Set(prev);
      if (next.has(classId)) next.delete(classId); else next.add(classId);
      return next;
    });
  };

  // ── Generate ──────────────────────────────────────────────────────────────
  // 2-seat minimum gap: check all seats within Manhattan distance 2
  const generateArrangement = () => {
    const globalQueues = new Map<string, { className: string; color: string; students: Student[] }>();
    classes.forEach(c => {
      globalQueues.set(c.id, { className: c.name, color: c.color, students: [...c.students].sort(() => Math.random() - 0.5) });
    });

    const hallQueues = new Map<string, Map<string, { className: string; color: string; students: Student[] }>>();
    halls.forEach(hall => {
      const assigned = hall.assignedClasses.length > 0 ? hall.assignedClasses : Array.from(globalQueues.keys());
      const q = new Map<string, { className: string; color: string; students: Student[] }>();
      assigned.forEach(cid => {
        const gq = globalQueues.get(cid);
        if (gq) q.set(cid, { ...gq, students: [...gq.students] });
      });
      hallQueues.set(hall.id, q);
    });

    const results: HallArrangement[] = halls.map(hall => {
      const seats: (SeatAssignment | null)[][] = Array.from({ length: hall.rows }, () => Array(hall.cols).fill(null));
      const breakdown: Record<string, number> = {};
      let assigned = 0;
      const q = hallQueues.get(hall.id)!;

      // ── 2-seat gap: collect all classIds within Manhattan dist ≤ 2 ──
      const getNearbyClasses = (r: number, c: number): Set<string> => {
        const nearby = new Set<string>();
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            if (dr === 0 && dc === 0) continue;
            if (Math.abs(dr) + Math.abs(dc) > 2) continue; // Manhattan dist ≤ 2
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < hall.rows && nc >= 0 && nc < hall.cols && seats[nr][nc]) {
              nearby.add(seats[nr][nc]!.classId);
            }
          }
        }
        return nearby;
      };

      // Also check diagonal-2: the 4 corner positions at distance 2 diagonally
      const getAllNearby = (r: number, c: number): Set<string> => {
        const nearby = getNearbyClasses(r, c);
        // Explicitly add diagonal-2
        [[-2,-2],[-2,2],[2,-2],[2,2]].forEach(([dr,dc]) => {
          const nr = r+dr, nc = c+dc;
          if (nr >= 0 && nr < hall.rows && nc >= 0 && nc < hall.cols && seats[nr][nc]) {
            nearby.add(seats[nr][nc]!.classId);
          }
        });
        return nearby;
      };

      // Zigzag fill positions
      const positions: [number,number][] = [];
      for (let r = 0; r < hall.rows; r++) {
        const cols = r % 2 === 0 ? [...Array(hall.cols).keys()] : [...Array(hall.cols).keys()].reverse();
        for (const c of cols) { if (!hall.disabled.includes(`${r}-${c}`)) positions.push([r, c]); }
      }

      for (const [r, c] of positions) {
        if (Array.from(q.values()).every(v => v.students.length === 0)) break;

        // Try with 2-seat gap first
        const nearby2 = getAllNearby(r, c);
        let cands = Array.from(q.entries())
          .filter(([id, v]) => v.students.length > 0 && !nearby2.has(id))
          .sort((a, b) => b[1].students.length - a[1].students.length);

        // Fallback: relax to 1-seat gap (direct neighbors only)
        if (!cands.length) {
          const nearby1 = new Set<string>();
          [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]].forEach(([dr,dc]) => {
            const nr = r+dr, nc = c+dc;
            if (nr>=0 && nr<hall.rows && nc>=0 && nc<hall.cols && seats[nr][nc]) nearby1.add(seats[nr][nc]!.classId);
          });
          cands = Array.from(q.entries())
            .filter(([id, v]) => v.students.length > 0 && !nearby1.has(id))
            .sort((a, b) => b[1].students.length - a[1].students.length);
        }

        // Final fallback: no restriction (to avoid leaving gaps)
        if (!cands.length) {
          cands = Array.from(q.entries()).filter(([, v]) => v.students.length > 0)
            .sort((a, b) => b[1].students.length - a[1].students.length);
        }

        if (cands.length) {
          const [classId, qv] = cands[0];
          const student = qv.students.shift()!;
          seats[r][c] = { row: r, col: c, classId, className: qv.className, admissionNo: student.admissionNo, studentName: student.name, color: qv.color };
          breakdown[qv.className] = (breakdown[qv.className] || 0) + 1;
          assigned++;
        }
      }

      return { hallId: hall.id, hallName: hall.name, seats, totalAssigned: assigned, classBreakdown: breakdown };
    });

    const totalSeated = results.reduce((s, r) => s + r.totalAssigned, 0);
    const totalStudents = classes.reduce((s, c) => s + c.students.length, 0);
    if (totalSeated < totalStudents) {
      alert(`Warning: Only ${totalSeated}/${totalStudents} students seated. Some halls may not have enough capacity for the 2-seat gap rule. Try adding more halls.`);
    }
    setArrangements(results);
    setStep("generate");
  };

  // ── CSV Import ─────────────────────────────────────────────────────────────
  const handleCSVImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || "");
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        const header = lines[0].toLowerCase();
        const hasHeader = header.includes("admission") || header.includes("class") || header.includes("name");
        const dataLines = hasHeader ? lines.slice(1) : lines;
        const classMap = new Map<string, Student[]>();
        dataLines.forEach(line => {
          const parts = line.split(",").map(s => s.trim().replace(/^"|"$/g, ""));
          if (parts.length < 2) return;
          const [admissionNo, name, className] = parts.length === 2 ? [parts[0], "", parts[1]] : [parts[0], parts[1], parts[2]];
          if (!admissionNo || !className) return;
          if (!classMap.has(className)) classMap.set(className, []);
          classMap.get(className)!.push({ admissionNo, name: name || admissionNo });
        });
        const imported: ClassData[] = Array.from(classMap.entries()).map(([name, students], i) => ({ id: uid(), name, color: CLASS_COLORS[i % CLASS_COLORS.length], students }));
        if (imported.length) { setClasses(imported); setSelectedClass(imported[0].id); alert(`Imported ${imported.length} classes, ${imported.reduce((s, c) => s + c.students.length, 0)} students.`); }
      } catch { alert("Parse error. Format: AdmissionNo,StudentName,ClassName"); }
    };
    reader.readAsText(file); e.target.value = "";
  };

  const handleStudentImport = (e: React.ChangeEvent<HTMLInputElement>, classId: string) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      const header = lines[0].toLowerCase();
      const hasHeader = header.includes("admission") || header.includes("name");
      const students: Student[] = (hasHeader ? lines.slice(1) : lines).map(line => {
        const [admissionNo, name] = line.split(",").map(s => s.trim().replace(/^"|"$/g, ""));
        return { admissionNo, name: name || admissionNo };
      }).filter(s => s.admissionNo);
      setClasses(prev => prev.map(c => c.id === classId ? { ...c, students } : c));
    };
    reader.readAsText(file); e.target.value = "";
  };

  const exportCSV = () => {
    let csv = "Hall,Seat(Row-Col),AdmissionNo,StudentName,Class\n";
    arrangements.forEach(arr => arr.seats.forEach((row, r) => row.forEach((seat, c) => {
      if (seat) csv += `"${arr.hallName}","${r+1}-${c+1}","${seat.admissionNo}","${seat.studentName}","${seat.className}"\n`;
    })));
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: `${exam.examName.replace(/\s+/g, "_")}_seating.csv` });
    a.click();
  };

  const exportSampleCSV = () => {
    const csv = `AdmissionNo,StudentName,Class\nCS23001,Arjun Kumar,CSE-A\nCS23002,Priya Sharma,CSE-A\nEC23001,Ananya Patel,ECE-B\nME23001,Sneha Reddy,MECH\nIT23001,Karthik Nair,IT`;
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: "sample_students.csv" });
    a.click();
  };

  const currentClass = classes.find(c => c.id === selectedClass);

  // ── Seat Card (screen view) ────────────────────────────────────────────────
  const SeatCard = ({ seat, r, c, mini = false }: { seat: SeatAssignment | null; r: number; c: number; mini?: boolean }) => {
    if (!seat) return (
      <div className={`flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950/50 ${mini ? "h-8 w-8" : "h-full"}`}>
        <span className="text-[10px] text-zinc-700">×</span>
      </div>
    );
    return (
      <div className={`relative overflow-hidden rounded-lg border ${mini ? "h-8 w-8" : ""}`}
        style={{ background: `${seat.color}15`, borderColor: `${seat.color}45` }}>
        {mini
          ? <div className="absolute inset-0 rounded-lg opacity-70" style={{ background: seat.color }} />
          : (
            <div className="relative flex h-full flex-col justify-center p-1.5">
              {viewOpts.showAdmNo && <div className="mono text-[11px] font-bold leading-tight truncate" style={{ color: seat.color }}>{seat.admissionNo}</div>}
              {viewOpts.showName && <div className="mt-0.5 line-clamp-1 text-[10px] leading-tight text-zinc-300">{seat.studentName}</div>}
              {viewOpts.showClass && <div className="mt-0.5 text-[9px] font-medium truncate" style={{ color: seat.color }}>{seat.className}</div>}
              {viewOpts.showSeat && <div className="absolute bottom-0.5 right-1 text-[8px] text-zinc-600 mono">{r+1}-{c+1}</div>}
            </div>
          )}
      </div>
    );
  };

  // ─── JSX ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#0b0c0f] text-zinc-100 selection:bg-violet-500/30">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');
        * { font-family: 'Outfit', system-ui, sans-serif; }
        .mono { font-family: 'JetBrains Mono', monospace; }
        @media print {
          body * { visibility: hidden; }
          .print-area, .print-area * { visibility: visible; }
          .print-area { position: absolute; left: 0; top: 0; width: 100%; }
          .no-print { display: none !important; }
          @page { margin: 8mm; size: A4 landscape; }
        }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-thumb { background: #27272a; border-radius: 6px; }
      `}</style>

      {/* ─── Header ─────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="absolute -inset-1 rounded-xl bg-violet-600/20 blur-lg" />
              <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                  <rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/>
                  <rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>
                </svg>
              </div>
            </div>
            <div>
              <div className="text-[16px] font-semibold">ExamSeat Pro</div>
              <div className="text-[10px] text-zinc-500 -mt-0.5">2-seat gap · Admission-based</div>
            </div>
          </div>

          <nav className="hidden items-center gap-1.5 md:flex">
            {[
              { k: "setup", label: "Exam Details" },
              { k: "classes", label: "Students" },
              { k: "halls", label: "Halls" },
              { k: "generate", label: "Arrange" },
              { k: "print", label: "Print" },
            ].map(s => (
              <button key={s.k} onClick={() => setStep(s.k as any)} className={`rounded-full border px-3 py-1.5 text-[13px] transition ${step === s.k ? "border-violet-500/50 bg-violet-500/10 text-violet-200 font-medium" : "border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:text-zinc-200"}`}>
                {s.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/60 px-3 py-1.5 text-[12px]">
              <span className="text-zinc-500">Students</span><span className="mono font-medium">{totals.totalStudents}</span>
              <span className="h-3 w-px bg-zinc-800" />
              <span className="text-zinc-500">Capacity</span><span className="mono font-medium text-emerald-400">{totals.totalCapacity}</span>
            </div>
            <button onClick={generateArrangement} disabled={totals.totalStudents === 0} className="rounded-full bg-white px-4 py-1.5 text-[13px] font-semibold text-black hover:bg-zinc-200 disabled:opacity-40">
              Generate
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:py-8">

        {/* ─── SETUP ───────────────────────────────────────────────────────── */}
        {step === "setup" && (
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="relative overflow-hidden rounded-[28px] border border-zinc-800 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.15),transparent_60%),#0f1014] p-8 sm:p-10">
              <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:36px_36px]" />
              <div className="relative">
                <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[11px] uppercase tracking-wider text-violet-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-400" /> 2-Seat Gap · Admission Based
                </div>
                <h1 className="mt-4 text-[30px] font-semibold leading-tight sm:text-[36px]">
                  Professional exam seating<br />with 2-seat gap guarantee.
                </h1>
                <p className="mt-3 text-[14px] text-zinc-400 max-w-lg">Import real student lists, assign classes to halls, configure dividers, and generate anti-cheating layouts where same-class students are always 2+ seats apart.</p>
                <div className="mt-8 grid gap-4 sm:grid-cols-2">
                  {[
                    { label: "Institution", key: "institution" },
                    { label: "Examination Name", key: "examName" },
                    { label: "Date", key: "date", type: "date" },
                    { label: "Chief Superintendent", key: "chiefSuperintendent" },
                  ].map(f => (
                    <label key={f.key}>
                      <span className="mb-1 block text-[12px] text-zinc-400">{f.label}</span>
                      <input type={f.type || "text"} value={(exam as any)[f.key]} onChange={e => setExam({ ...exam, [f.key]: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-[14px] outline-none focus:border-violet-500/50" />
                    </label>
                  ))}
                  <label>
                    <span className="mb-1 block text-[12px] text-zinc-400">Session</span>
                    <select value={exam.session} onChange={e => setExam({ ...exam, session: e.target.value as any })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-[14px] outline-none focus:border-violet-500/50">
                      <option>FN</option><option>AN</option><option>EVENING</option>
                    </select>
                  </label>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-5">
                <h3 className="font-medium">Quick Stats</h3>
                <div className="mt-3 grid grid-cols-3 gap-3">
                  {[{ l: "Classes", v: classes.length }, { l: "Students", v: totals.totalStudents }, { l: "Halls", v: halls.length }].map(s => (
                    <div key={s.l} className="rounded-xl border border-zinc-800 bg-zinc-950/60 py-3 text-center">
                      <div className="mono text-[20px] font-semibold">{s.v}</div>
                      <div className="mt-0.5 text-[11px] uppercase text-zinc-500">{s.l}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-3">
                  <div className="mb-1 flex justify-between text-[11px]"><span className="text-zinc-400">Capacity used</span><span className="text-zinc-300 mono">{totals.utilization}%</span></div>
                  <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden"><div className="h-full bg-gradient-to-r from-violet-600 to-indigo-500" style={{ width: `${Math.min(100, totals.utilization)}%` }} /></div>
                </div>
              </div>
              <div className="rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-5">
                <h3 className="font-medium">Import Students</h3>
                <p className="mt-1 text-[12px] text-zinc-500">CSV: AdmissionNo, StudentName, ClassName</p>
                <div className="mt-3 flex gap-2">
                  <input ref={fileInputRef} type="file" accept=".csv" onChange={handleCSVImport} className="hidden" />
                  <button onClick={() => fileInputRef.current?.click()} className="flex-1 rounded-xl bg-violet-600 py-2 text-[13px] font-medium text-white hover:bg-violet-500">Import CSV</button>
                  <button onClick={exportSampleCSV} className="rounded-xl border border-zinc-700 px-4 py-2 text-[13px] hover:bg-zinc-800">Sample</button>
                </div>
              </div>
              <div className="rounded-[24px] border border-violet-500/10 bg-violet-500/5 p-5">
                <h3 className="font-medium text-[14px] text-violet-200">Key Features</h3>
                <ul className="mt-3 space-y-2 text-[13px] text-zinc-400">
                  {["Minimum 2-seat gap between same-class students","Per-hall class assignment","Row & column hall dividers","Class-type print layout (per class)","Hide specific classes from print","Bigger font print-ready charts"].map(f => (
                    <li key={f} className="flex gap-2"><span className="text-violet-400 mt-0.5">✓</span>{f}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* ─── CLASSES ─────────────────────────────────────────────────────── */}
        {step === "classes" && (
          <div className="grid gap-5 xl:grid-cols-[300px_1fr]">
            <div className="rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Classes</h2>
                <button onClick={() => { const id = uid(); setClasses([...classes, { id, name: `Class-${classes.length+1}`, color: CLASS_COLORS[classes.length % CLASS_COLORS.length], students: [] }]); setSelectedClass(id); }} className="rounded-lg bg-violet-600 px-2.5 py-1 text-[12px] font-medium text-white hover:bg-violet-500">+ Add</button>
              </div>
              <div className="mt-3 space-y-1.5 max-h-[520px] overflow-auto">
                {classes.map(c => (
                  <button key={c.id} onClick={() => setSelectedClass(c.id)} className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${selectedClass === c.id ? "border-violet-500/50 bg-violet-500/10" : "border-zinc-800 bg-zinc-950/50 hover:border-zinc-700"}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5"><span className="h-3 w-3 rounded-full" style={{ background: c.color }} /><span className="text-[14px] font-medium">{c.name}</span></div>
                      <span className="mono text-[12px] text-zinc-500">{c.students.length}</span>
                    </div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-zinc-800">
                      <div className="h-full" style={{ width: `${totals.totalStudents ? (c.students.length / totals.totalStudents) * 100 : 0}%`, background: c.color }} />
                    </div>
                  </button>
                ))}
              </div>
              <div className="mt-3 border-t border-zinc-800 pt-3">
                <input ref={fileInputRef} type="file" accept=".csv" onChange={handleCSVImport} className="hidden" />
                <button onClick={() => fileInputRef.current?.click()} className="w-full rounded-xl border border-zinc-700 py-2 text-[13px] hover:bg-zinc-800">Import All (CSV)</button>
              </div>
            </div>

            <div className="rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-5">
              {currentClass ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <input type="color" value={currentClass.color} onChange={e => setClasses(prev => prev.map(c => c.id === currentClass.id ? { ...c, color: e.target.value } : c))} className="h-9 w-9 cursor-pointer rounded-xl border border-zinc-800 bg-transparent" />
                      <div>
                        <input value={currentClass.name} onChange={e => setClasses(prev => prev.map(c => c.id === currentClass.id ? { ...c, name: e.target.value } : c))} className="bg-transparent text-[20px] font-semibold outline-none" />
                        <div className="text-[12px] text-zinc-500">{currentClass.students.length} students</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input ref={studentFileRef} type="file" accept=".csv" onChange={e => handleStudentImport(e, currentClass.id)} className="hidden" />
                      <button onClick={() => studentFileRef.current?.click()} className="rounded-xl border border-zinc-700 px-3 py-1.5 text-[12px] hover:bg-zinc-800">Import CSV</button>
                      <button onClick={() => setClasses(prev => prev.map(c => c.id === currentClass.id ? { ...c, students: [...c.students, { admissionNo: `NEW${c.students.length+1}`, name: "" }] } : c))} className="rounded-xl bg-zinc-800 px-3 py-1.5 text-[12px] hover:bg-zinc-700">+ Student</button>
                      <button onClick={() => { if (confirm("Delete class?")) { setClasses(prev => prev.filter(c => c.id !== currentClass.id)); setSelectedClass(classes[0]?.id || ""); } }} className="rounded-xl border border-red-900/40 px-3 py-1.5 text-[12px] text-red-400 hover:bg-red-950/30">Delete</button>
                    </div>
                  </div>
                  <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-800">
                    <div className="max-h-[500px] overflow-auto">
                      <table className="w-full text-[13px]">
                        <thead className="sticky top-0 bg-zinc-950/95 backdrop-blur">
                          <tr className="border-b border-zinc-800 text-left text-[11px] uppercase tracking-wider text-zinc-500">
                            <th className="w-10 px-3 py-2.5 font-medium">#</th>
                            <th className="px-3 py-2.5 font-medium">Admission No</th>
                            <th className="px-3 py-2.5 font-medium">Student Name</th>
                            <th className="w-8 px-3 py-2.5" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-900">
                          {currentClass.students.map((s, idx) => (
                            <tr key={idx} className="hover:bg-zinc-950/40">
                              <td className="px-3 py-1.5 text-zinc-600 mono text-[11px]">{idx + 1}</td>
                              <td className="px-3 py-1.5">
                                <input value={s.admissionNo} onChange={e => setClasses(prev => prev.map(c => c.id === currentClass.id ? { ...c, students: c.students.map((st, i) => i === idx ? { ...st, admissionNo: e.target.value.toUpperCase() } : st) } : c))} className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 mono outline-none hover:border-zinc-800 focus:border-violet-500/50 focus:bg-zinc-950" />
                              </td>
                              <td className="px-3 py-1.5">
                                <input value={s.name} placeholder="Student name" onChange={e => setClasses(prev => prev.map(c => c.id === currentClass.id ? { ...c, students: c.students.map((st, i) => i === idx ? { ...st, name: e.target.value } : st) } : c))} className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 outline-none hover:border-zinc-800 focus:border-violet-500/50 focus:bg-zinc-950" />
                              </td>
                              <td className="px-3 py-1.5 text-right">
                                <button onClick={() => setClasses(prev => prev.map(c => c.id === currentClass.id ? { ...c, students: c.students.filter((_, i) => i !== idx) } : c))} className="rounded p-1 text-zinc-600 hover:text-red-400">
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
                                </button>
                              </td>
                            </tr>
                          ))}
                          {currentClass.students.length === 0 && <tr><td colSpan={4} className="px-3 py-12 text-center text-zinc-600">No students. Import CSV or add manually.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-zinc-600">Per-class CSV: AdmissionNo,StudentName (one per row)</p>
                </>
              ) : <div className="py-20 text-center text-zinc-600">Select a class</div>}
            </div>
          </div>
        )}

        {/* ─── HALLS ───────────────────────────────────────────────────────── */}
        {step === "halls" && (
          <div className="grid gap-5 xl:grid-cols-[1fr_280px]">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[18px] font-semibold">Examination Halls</h2>
                <div className="flex flex-wrap gap-2">
                  {[{ n: "Classroom", r: 6, c: 5 }, { n: "Medium Hall", r: 8, c: 8 }, { n: "Lab", r: 5, c: 6 }].map(t => (
                    <button key={t.n} onClick={() => setHalls(prev => [...prev, mkHall(`${t.n} ${prev.length + 1}`, t.r, t.c)])} className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-1.5 text-[12px] hover:bg-zinc-800">+ {t.n}</button>
                  ))}
                  <button onClick={() => setHalls(prev => [...prev, mkHall(`Hall-${prev.length + 101}`, 6, 5)])} className="rounded-xl bg-violet-600 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-violet-500">+ Custom</button>
                </div>
              </div>

              {halls.map(hall => {
                const capacity = hall.rows * hall.cols - hall.disabled.length;
                const tab = hallTab(hall.id);
                const assignedClsNames = hall.assignedClasses.length === 0 ? "All classes" : hall.assignedClasses.map(id => classes.find(c => c.id === id)?.name || "?").join(", ");
                return (
                  <div key={hall.id} className="overflow-hidden rounded-[24px] border border-zinc-800 bg-zinc-900/40">
                    <div className="flex items-center gap-3 border-b border-zinc-800 bg-zinc-950/60 px-4 py-3">
                      <input value={hall.name} onChange={e => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, name: e.target.value } : h))} className="flex-1 bg-transparent text-[15px] font-medium outline-none" />
                      <div className="flex items-center gap-2 text-[12px] text-zinc-500">
                        <span className="mono">{hall.rows}×{hall.cols}</span>
                        <span className="text-emerald-400 font-medium">{capacity} seats</span>
                        {hall.disabled.length > 0 && <span className="text-amber-400">{hall.disabled.length} off</span>}
                        {hall.dividers.length > 0 && <span className="text-indigo-400">{hall.dividers.length} div</span>}
                      </div>
                      <button onClick={() => setHalls(prev => prev.filter(h => h.id !== hall.id))} className="rounded-lg p-1.5 text-zinc-600 hover:text-red-400 hover:bg-red-950/30">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
                      </button>
                    </div>

                    <div className="flex border-b border-zinc-800/60">
                      {(["seats", "classes", "dividers"] as const).map(t => (
                        <button key={t} onClick={() => setHallTab(hall.id, t)} className={`px-4 py-2 text-[12px] capitalize transition border-b-2 ${tab === t ? "border-violet-500 text-violet-300" : "border-transparent text-zinc-500 hover:text-zinc-300"}`}>{t}</button>
                      ))}
                    </div>

                    <div className="p-4">
                      {tab === "seats" && (
                        <>
                          <div className="flex flex-wrap items-center gap-3 mb-4">
                            <label className="flex items-center gap-1.5 text-[12px]"><span className="text-zinc-500">Rows</span><input type="number" min={1} max={20} value={hall.rows} onChange={e => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, rows: Math.max(1, parseInt(e.target.value) || 1), disabled: [] } : h))} className="w-14 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-center mono outline-none" /></label>
                            <label className="flex items-center gap-1.5 text-[12px]"><span className="text-zinc-500">Cols</span><input type="number" min={1} max={20} value={hall.cols} onChange={e => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, cols: Math.max(1, parseInt(e.target.value) || 1), disabled: [] } : h))} className="w-14 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-center mono outline-none" /></label>
                            <button onClick={() => setGridEditorId(gridEditorId === hall.id ? null : hall.id)} className={`rounded-xl border px-3 py-1.5 text-[12px] transition ${gridEditorId === hall.id ? "border-violet-500/50 bg-violet-500/10 text-violet-200" : "border-zinc-800 hover:bg-zinc-800"}`}>{gridEditorId === hall.id ? "Hide Layout" : "Edit Disabled Seats"}</button>
                            {hall.disabled.length > 0 && <button onClick={() => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, disabled: [] } : h))} className="rounded-xl border border-zinc-800 px-3 py-1.5 text-[12px] text-zinc-500 hover:text-zinc-300">Clear All</button>}
                          </div>
                          {gridEditorId === hall.id && (
                            <div className="overflow-auto rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                              <div className="mb-2 text-[11px] text-zinc-500">Click to disable seats (pillars, broken desks, doors)</div>
                              <div className="inline-grid gap-1" style={{ gridTemplateColumns: `repeat(${hall.cols},minmax(0,1fr))` }}>
                                {Array.from({ length: hall.rows }).map((_, r) => Array.from({ length: hall.cols }).map((__, c) => {
                                  const key = `${r}-${c}`;
                                  const dis = hall.disabled.includes(key);
                                  return <button key={key} title={`Row ${r+1}, Col ${c+1}`} onClick={() => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, disabled: dis ? h.disabled.filter(d => d !== key) : [...h.disabled, key] } : h))} className={`h-8 w-8 rounded-lg border text-[10px] mono font-medium transition ${dis ? "border-red-500/60 bg-red-500/20 text-red-300" : "border-zinc-700 bg-zinc-800 hover:bg-zinc-600 text-zinc-400"}`}>{dis ? "✕" : `${r+1}`}</button>;
                                }))}
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {tab === "classes" && (
                        <div>
                          <div className="mb-3 flex items-center justify-between">
                            <div>
                              <div className="text-[14px] font-medium">Assign Classes to this Hall</div>
                              <div className="text-[12px] text-zinc-500 mt-0.5">Empty selection = all classes. Pick specific classes to restrict.</div>
                            </div>
                            <button onClick={() => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, assignedClasses: [] } : h))} className="rounded-lg border border-zinc-800 px-2.5 py-1 text-[12px] hover:bg-zinc-800">Reset (All)</button>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {classes.map(c => {
                              const assigned = hall.assignedClasses.includes(c.id);
                              return (
                                <button key={c.id} onClick={() => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, assignedClasses: assigned ? h.assignedClasses.filter(id => id !== c.id) : [...h.assignedClasses, c.id] } : h))} className="flex items-center gap-2.5 rounded-xl border p-3 text-left transition" style={assigned ? { borderColor: `${c.color}60`, background: `${c.color}10` } : { borderColor: "#27272a", background: "transparent" }}>
                                  <div className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border-2 transition" style={assigned ? { background: c.color, borderColor: c.color } : { borderColor: "#52525b" }}>
                                    {assigned && <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 5l2.5 2.5L8 3" stroke="white" strokeWidth="1.5" /></svg>}
                                  </div>
                                  <div>
                                    <div className="text-[13px] font-medium">{c.name}</div>
                                    <div className="text-[11px] text-zinc-500 mono">{c.students.length} students</div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                          <div className="mt-3 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-[12px] text-zinc-400">
                            <span className="font-medium text-zinc-300">Assigned: </span>{assignedClsNames}
                          </div>
                        </div>
                      )}

                      {tab === "dividers" && (
                        <div>
                          <div className="mb-3 flex items-center justify-between">
                            <div>
                              <div className="text-[14px] font-medium">Hall Dividers</div>
                              <div className="text-[12px] text-zinc-500 mt-0.5">Add aisles between rows or columns.</div>
                            </div>
                            <div className="flex gap-2">
                              <button onClick={() => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, dividers: [...h.dividers, { after: Math.floor(h.rows / 2) - 1, type: "row", label: "Aisle" }] } : h))} className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-[12px] hover:bg-zinc-800">+ Row Divider</button>
                              <button onClick={() => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, dividers: [...h.dividers, { after: Math.floor(h.cols / 2) - 1, type: "col", label: "Aisle" }] } : h))} className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-[12px] hover:bg-zinc-800">+ Col Divider</button>
                            </div>
                          </div>
                          {hall.dividers.length === 0 && <div className="rounded-xl border border-dashed border-zinc-800 py-8 text-center text-[13px] text-zinc-600">No dividers. Add above.</div>}
                          <div className="space-y-2">
                            {hall.dividers.map((div, di) => (
                              <div key={di} className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5">
                                <div className={`rounded-lg px-2 py-0.5 text-[11px] font-medium ${div.type === "row" ? "bg-indigo-500/20 text-indigo-300" : "bg-amber-500/20 text-amber-300"}`}>{div.type === "row" ? "ROW" : "COL"}</div>
                                <div className="flex items-center gap-1.5 text-[13px]">
                                  <span className="text-zinc-400">After {div.type === "row" ? "row" : "col"}</span>
                                  <input type="number" min={1} max={div.type === "row" ? hall.rows - 1 : hall.cols - 1} value={div.after + 1} onChange={e => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, dividers: h.dividers.map((d, i) => i === di ? { ...d, after: Math.max(0, (parseInt(e.target.value) || 1) - 1) } : d) } : h))} className="w-14 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-center mono outline-none" />
                                </div>
                                <input value={div.label || ""} placeholder="Label (optional)" onChange={e => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, dividers: h.dividers.map((d, i) => i === di ? { ...d, label: e.target.value } : d) } : h))} className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-[12px] outline-none" />
                                <button onClick={() => setHalls(prev => prev.map(h => h.id === hall.id ? { ...h, dividers: h.dividers.filter((_, i) => i !== di) } : h))} className="text-zinc-600 hover:text-red-400">
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-4">
              <div className="rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-4">
                <h3 className="font-medium">Hall Summary</h3>
                <div className="mt-3 space-y-2">
                  {halls.map(h => {
                    const cap = h.rows * h.cols - h.disabled.length;
                    const assigned = h.assignedClasses.length === 0 ? "All" : h.assignedClasses.map(id => classes.find(c => c.id === id)?.name || "?").join(", ");
                    return (
                      <div key={h.id} className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-2.5">
                        <div className="flex justify-between text-[13px]"><span className="font-medium truncate">{h.name}</span><span className="mono text-emerald-400">{cap}</span></div>
                        <div className="mt-1 text-[11px] text-zinc-500 truncate">Classes: {assigned}</div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 border-t border-zinc-800 pt-3 flex justify-between text-[13px]">
                  <span className="text-zinc-500">Total capacity</span><span className="mono font-medium text-emerald-400">{totals.totalCapacity}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── GENERATE ────────────────────────────────────────────────────── */}
        {step === "generate" && (
          <div>
            {arrangements.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-[24px] border border-dashed border-zinc-800 py-24 text-center">
                <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/10 border border-violet-500/20 mb-4">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-violet-400"><path d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
                </div>
                <h3 className="text-[18px] font-medium">Ready to arrange {totals.totalStudents} students</h3>
                <p className="mt-2 max-w-md text-[14px] text-zinc-500">Minimum 2-seat gap ensures same-class students are always separated. Each gets a unique seat with their admission number.</p>
                <button onClick={generateArrangement} className="mt-6 rounded-xl bg-white px-6 py-2.5 text-[14px] font-semibold text-black hover:bg-zinc-200">Generate Now</button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[18px] font-semibold">Seating Arrangement</h2>
                    <p className="text-[13px] text-zinc-500">{arrangements.reduce((s, a) => s + a.totalAssigned, 0)} students • 2-seat gap enforced</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-2 py-1.5">
                      <span className="text-[11px] text-zinc-500 mr-1">View:</span>
                      {([
                        { key: "showAdmNo", label: "Adm.No" },
                        { key: "showName", label: "Name" },
                        { key: "showClass", label: "Class" },
                        { key: "showSeat", label: "Seat#" },
                        { key: "compact", label: "Mini" },
                      ] as { key: keyof ViewOptions; label: string }[]).map(({ key, label }) => (
                        <button key={key} onClick={() => setViewOpts(v => ({ ...v, [key]: !v[key] }))} className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${viewOpts[key] ? "border-violet-500/50 bg-violet-500/10 text-violet-200" : "border-zinc-800 text-zinc-600 hover:text-zinc-400"}`}>{label}</button>
                      ))}
                    </div>
                    <button onClick={exportCSV} className="rounded-xl border border-zinc-700 px-3.5 py-1.5 text-[13px] hover:bg-zinc-800">Export CSV</button>
                    <button onClick={() => setStep("print")} className="rounded-xl bg-violet-600 px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-violet-500">Print</button>
                    <button onClick={generateArrangement} className="rounded-xl border border-zinc-800 px-3.5 py-1.5 text-[13px] hover:bg-zinc-900">Regenerate</button>
                  </div>
                </div>

                {arrangements.map(arr => {
                  const hall = halls.find(h => h.id === arr.hallId);
                  const rowDividers = (hall?.dividers || []).filter(d => d.type === "row");
                  const colDividers = (hall?.dividers || []).filter(d => d.type === "col");
                  return (
                    <div key={arr.hallId} className="overflow-hidden rounded-[24px] border border-zinc-800 bg-zinc-900/40">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/60 px-4 py-3">
                        <div>
                          <h3 className="font-semibold">{arr.hallName}</h3>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {Object.entries(arr.classBreakdown).map(([cls, count]) => {
                              const cd = classes.find(c => c.name === cls);
                              return <span key={cls} className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px]"><span className="h-1.5 w-1.5 rounded-full" style={{ background: cd?.color }} />{cls}: {count}</span>;
                            })}
                          </div>
                        </div>
                        <span className="mono text-[12px] text-zinc-500">{arr.totalAssigned} students</span>
                      </div>
                      <div className="p-4 overflow-auto">
                        {arr.seats.map((row, r) => {
                          const rowDiv = rowDividers.find(d => d.after === r - 1);
                          return (
                            <div key={r}>
                              {rowDiv && (
                                <div className="flex items-center gap-2 my-2">
                                  <div className="flex-1 border-t-2 border-dashed border-indigo-500/40" />
                                  <span className="text-[10px] text-indigo-400 font-medium px-2 rounded border border-indigo-500/30 bg-indigo-500/10">{rowDiv.label || "Aisle"}</span>
                                  <div className="flex-1 border-t-2 border-dashed border-indigo-500/40" />
                                </div>
                              )}
                              <div className="flex gap-1.5 mb-1.5">
                                {row.map((seat, c) => {
                                  const colDiv = colDividers.find(d => d.after === c - 1);
                                  return (
                                    <div key={c} className="flex items-stretch gap-1.5">
                                      {colDiv && (
                                        <div className="flex flex-col items-center justify-center w-4">
                                          <div className="flex-1 border-l-2 border-dashed border-amber-500/40" />
                                          {r === 0 && <span className="text-[8px] text-amber-400 rotate-90 whitespace-nowrap">{colDiv.label || "Aisle"}</span>}
                                          <div className="flex-1 border-l-2 border-dashed border-amber-500/40" />
                                        </div>
                                      )}
                                      <div style={{ height: viewOpts.compact ? "32px" : "78px", minWidth: viewOpts.compact ? "32px" : "92px" }}>
                                        <SeatCard seat={seat} r={r} c={c} mini={viewOpts.compact} />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                        <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-600">
                          <span>← Entrance / Front of Hall</span>
                          <span>Row-Col numbering →</span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                <div className="rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-4">
                  <h3 className="text-[14px] font-medium mb-3">Class Legend</h3>
                  <div className="flex flex-wrap gap-3">
                    {classes.map(c => (
                      <div key={c.id} className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
                        <div className="h-4 w-4 rounded-md" style={{ background: c.color }} />
                        <span className="text-[13px] font-medium">{c.name}</span>
                        <span className="mono text-[11px] text-zinc-500">{c.students.length}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── PRINT ───────────────────────────────────────────────────────── */}
        {step === "print" && (
          <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
            {/* Sidebar */}
            <div className="no-print h-fit space-y-4 rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-5">
              <h3 className="font-semibold text-[15px]">Print Settings</h3>

              {/* Hall selector */}
              <label className="block">
                <span className="text-[12px] text-zinc-500">Select Hall</span>
                <select value={printHall} onChange={e => setPrintHall(e.target.value)} className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-[13px] outline-none">
                  <option value="all">All Halls</option>
                  {arrangements.map(a => <option key={a.hallId} value={a.hallId}>{a.hallName}</option>)}
                </select>
              </label>

              {/* Layout selector */}
              <div>
                <span className="text-[12px] text-zinc-500">Layout Style</span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {([
                    { v: "seat-chart", label: "Seat Chart", desc: "Hall grid layout" },
                    { v: "class-type", label: "Class-Type", desc: "Grouped by class" },
                  ] as { v: PrintLayout; label: string; desc: string }[]).map(opt => (
                    <button key={opt.v} onClick={() => setPrintLayout(opt.v)} className={`rounded-xl border p-2.5 text-left transition ${printLayout === opt.v ? "border-violet-500/50 bg-violet-500/10" : "border-zinc-800 hover:border-zinc-700"}`}>
                      <div className={`text-[13px] font-medium ${printLayout === opt.v ? "text-violet-200" : ""}`}>{opt.label}</div>
                      <div className="text-[11px] text-zinc-500">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* View toggles */}
              <div className="border-t border-zinc-800 pt-3">
                <div className="mb-2 text-[12px] text-zinc-500">Show / Hide Fields</div>
                <div className="space-y-1.5">
                  <Toggle on={viewOpts.showAdmNo} onToggle={() => setViewOpts(v => ({ ...v, showAdmNo: !v.showAdmNo }))} label="Admission Number" />
                  <Toggle on={viewOpts.showName} onToggle={() => setViewOpts(v => ({ ...v, showName: !v.showName }))} label="Student Name" />
                  <Toggle on={viewOpts.showClass} onToggle={() => setViewOpts(v => ({ ...v, showClass: !v.showClass }))} label="Class Label" />
                  <Toggle on={viewOpts.showSeat} onToggle={() => setViewOpts(v => ({ ...v, showSeat: !v.showSeat }))} label="Seat Number" />
                </div>
              </div>

              {/* Hide specific classes */}
              <div className="border-t border-zinc-800 pt-3">
                <div className="mb-2 text-[12px] text-zinc-500">Hide Classes from Print</div>
                <div className="space-y-1.5">
                  {classes.map(c => {
                    const hidden = hiddenPrintClasses.has(c.id);
                    return (
                      <button key={c.id} onClick={() => togglePrintClass(c.id)} className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-[12px] transition ${hidden ? "border-red-500/30 bg-red-500/5 text-red-300" : "border-zinc-800 text-zinc-300 hover:border-zinc-700"}`}>
                        <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: hidden ? "#ef4444" : c.color }} />
                        <span className="flex-1 text-left">{c.name}</span>
                        <span className={`text-[10px] mono ${hidden ? "text-red-400" : "text-zinc-600"}`}>{hidden ? "HIDDEN" : c.students.length}</span>
                      </button>
                    );
                  })}
                  {hiddenPrintClasses.size > 0 && (
                    <button onClick={() => setHiddenPrintClasses(new Set())} className="w-full rounded-lg border border-zinc-800 py-1.5 text-[12px] text-zinc-500 hover:text-zinc-300">Show All</button>
                  )}
                </div>
              </div>

              <button onClick={() => window.print()} className="w-full rounded-xl bg-white py-2.5 text-[14px] font-semibold text-black hover:bg-zinc-200">🖨 Print / Save PDF</button>
              <button onClick={exportCSV} className="w-full rounded-xl border border-zinc-700 py-2 text-[13px] hover:bg-zinc-800">Download CSV</button>
              <div className="rounded-xl bg-zinc-950 p-3 text-[11px] text-zinc-500">Enable "Background graphics" in your print dialog for colors.</div>
            </div>

            {/* Print preview */}
            <div className="space-y-8">
              {(printHall === "all" ? arrangements : arrangements.filter(a => a.hallId === printHall)).map(arr => {
                const hall = halls.find(h => h.id === arr.hallId);
                const rowDividers = (hall?.dividers || []).filter(d => d.type === "row");
                const colDividers = (hall?.dividers || []).filter(d => d.type === "col");

                // Filter out hidden classes from seats
                const filteredSeats: (SeatAssignment | null)[][] = arr.seats.map(row =>
                  row.map(seat => (seat && hiddenPrintClasses.has(seat.classId)) ? null : seat)
                );
                const allSeats = filteredSeats.flatMap((row, r) => row.map((s, c) => s ? { ...s, pos: `${r+1}-${c+1}` } : null)).filter(Boolean) as (SeatAssignment & { pos: string })[];
                const visibleClasses = classes.filter(c => !hiddenPrintClasses.has(c.id) && Object.keys(arr.classBreakdown).includes(c.name));

                return (
                  <div key={arr.hallId} className="print-area overflow-hidden rounded-[24px] border-2 border-zinc-300 bg-white text-zinc-900">
                    {/* Header */}
                    <div className="border-b-[3px] border-zinc-900 bg-zinc-50 px-7 py-5">
                      <div className="flex items-start justify-between">
                        <div>
                          <h1 className="text-[22px] font-black uppercase tracking-wide leading-tight">{exam.institution}</h1>
                          <p className="text-[15px] text-zinc-700 font-semibold mt-0.5">{exam.examName}</p>
                        </div>
                        <div className="text-right">
                          <div className="text-[13px] font-bold">{exam.session} • {new Date(exam.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</div>
                          <div className="text-[12px] text-zinc-500 mt-0.5">Chief: {exam.chiefSuperintendent}</div>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t-2 border-zinc-200 pt-3">
                        <h2 className="text-[19px] font-black">{arr.hallName} — Seating Plan</h2>
                        <div className="flex items-center gap-3 text-[12px]">
                          <span className="font-bold">Total: <span className="mono">{allSeats.length}</span></span>
                          {Object.entries(arr.classBreakdown).filter(([cls]) => visibleClasses.some(c => c.name === cls)).map(([cls, n]) => (
                            <span key={cls} className="flex items-center gap-1 font-medium">{cls}: <span className="mono">{n}</span></span>
                          ))}
                        </div>
                      </div>
                      {/* Color legend */}
                      <div className="mt-2.5 flex flex-wrap gap-3">
                        {visibleClasses.map(c => (
                          <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 px-2.5 py-0.5 text-[11px] font-medium" style={{ background: `${c.color}15` }}>
                            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.color }} />{c.name}
                          </span>
                        ))}
                        {hiddenPrintClasses.size > 0 && <span className="text-[11px] text-zinc-400 italic">{hiddenPrintClasses.size} class(es) hidden</span>}
                      </div>
                    </div>

                    {/* ── Seat Chart Layout ── */}
                    {printLayout === "seat-chart" && (
                      <div className="px-6 py-5">
                        <div className="mb-2.5 text-[11px] font-bold uppercase tracking-widest text-zinc-400">← Front of Examination Hall (Board / Blackboard)</div>
                        <div className="overflow-hidden rounded-xl border-[2.5px] border-zinc-900">
                          <table className="w-full border-collapse" style={{ tableLayout: "fixed" }}>
                            <colgroup>{filteredSeats[0]?.map((_, ci) => <col key={ci} style={{ width: `${100 / (filteredSeats[0]?.length || 1)}%` }} />)}</colgroup>
                            <tbody>
                              {filteredSeats.map((row, r) => {
                                const rowDiv = rowDividers.find(d => d.after === r - 1);
                                return (
                                  <>
                                    {rowDiv && (
                                      <tr key={`div-${r}`}>
                                        <td colSpan={row.length} className="border border-zinc-200 bg-indigo-50 py-1.5 text-center text-[10px] font-black uppercase tracking-widest text-indigo-600">
                                          {rowDiv.label || "── AISLE ──"}
                                        </td>
                                      </tr>
                                    )}
                                    <tr key={r}>
                                      {row.map((seat, c) => {
                                        const colDiv = colDividers.find(d => d.after === c - 1);
                                        return (
                                          <td key={c} className="border border-zinc-300 p-0 align-top" style={{
                                            borderLeft: colDiv ? "3.5px solid #6366f1" : undefined,
                                            background: seat ? `${seat.color}12` : "#fafafa",
                                            height: "68px",
                                          }}>
                                            {seat ? (
                                              <div className="px-2 py-1.5">
                                                {viewOpts.showAdmNo && <div className="mono text-[14px] font-black leading-none tracking-tight">{seat.admissionNo}</div>}
                                                {viewOpts.showName && <div className="mt-0.5 line-clamp-1 text-[10px] leading-snug text-zinc-700">{seat.studentName}</div>}
                                                {viewOpts.showClass && <div className="mt-0.5 text-[10px] font-bold uppercase tracking-wide" style={{ color: seat.color }}>{seat.className}</div>}
                                                {viewOpts.showSeat && <div className="mt-0.5 text-right text-[8px] text-zinc-400 mono">{r+1}-{c+1}</div>}
                                              </div>
                                            ) : (
                                              <div className="flex h-full items-center justify-center text-zinc-200 text-[13px]">—</div>
                                            )}
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  </>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-400">
                          <span>Entrance →</span>
                          <span>Invigilator: _________________________ &nbsp;&nbsp; Sign: _______________</span>
                        </div>
                      </div>
                    )}

                    {/* ── Class-Type Layout ── */}
                    {printLayout === "class-type" && (
                      <div className="px-6 py-5">
                        <div className="mb-3 text-[11px] font-bold uppercase tracking-widest text-zinc-400">Class-wise Seating — {arr.hallName}</div>
                        <div className="space-y-5">
                          {visibleClasses.map(cls => {
                            const classSeats = allSeats.filter(s => s.classId === cls.id);
                            if (!classSeats.length) return null;
                            return (
                              <div key={cls.id} className="overflow-hidden rounded-xl border-2" style={{ borderColor: `${cls.color}60` }}>
                                {/* Class header */}
                                <div className="flex items-center justify-between px-4 py-2.5" style={{ background: `${cls.color}18`, borderBottom: `2px solid ${cls.color}40` }}>
                                  <div className="flex items-center gap-2.5">
                                    <div className="h-5 w-5 rounded-md" style={{ background: cls.color }} />
                                    <span className="text-[16px] font-black">{cls.name}</span>
                                  </div>
                                  <span className="mono text-[13px] font-bold text-zinc-600">{classSeats.length} Students · Hall: {arr.hallName}</span>
                                </div>
                                {/* Student grid */}
                                <div className="p-3">
                                  <table className="w-full border-collapse text-[12px]">
                                    <thead>
                                      <tr style={{ background: `${cls.color}10` }}>
                                        <th className="border border-zinc-300 px-2 py-1.5 text-left font-bold text-zinc-700 w-10">#</th>
                                        <th className="border border-zinc-300 px-2 py-1.5 text-left font-bold text-zinc-700">Admission No</th>
                                        <th className="border border-zinc-300 px-2 py-1.5 text-left font-bold text-zinc-700">Student Name</th>
                                        <th className="border border-zinc-300 px-2 py-1.5 text-left font-bold text-zinc-700 w-16">Seat</th>
                                        <th className="border border-zinc-300 px-2 py-1.5 text-left font-bold text-zinc-700 w-28">Signature</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {classSeats.sort((a, b) => a.admissionNo.localeCompare(b.admissionNo)).map((s, i) => (
                                        <tr key={i} className={i % 2 === 0 ? "bg-white" : ""} style={{ background: i % 2 !== 0 ? `${cls.color}06` : "white" }}>
                                          <td className="border border-zinc-300 px-2 py-1.5 mono text-zinc-500">{i + 1}</td>
                                          <td className="border border-zinc-300 px-2 py-1.5 font-black mono text-[13px]">{s.admissionNo}</td>
                                          <td className="border border-zinc-300 px-2 py-1.5 font-medium">{s.studentName}</td>
                                          <td className="border border-zinc-300 px-2 py-1.5 mono font-bold text-[12px]" style={{ color: cls.color }}>{s.pos}</td>
                                          <td className="border border-zinc-300 px-2 py-1.5" />
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Attendance Register (Seat Chart only) */}
                    {printLayout === "seat-chart" && (
                      <div className="border-t-2 border-zinc-200 px-6 py-5">
                        <h3 className="mb-3 text-[14px] font-black uppercase tracking-wide">Attendance Register — {arr.hallName}</h3>
                        <table className="w-full border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-zinc-100">
                              <th className="border border-zinc-400 px-2 py-1.5 text-left font-bold w-8">#</th>
                              <th className="border border-zinc-400 px-2 py-1.5 text-left font-bold">Admission No</th>
                              <th className="border border-zinc-400 px-2 py-1.5 text-left font-bold">Student Name</th>
                              <th className="border border-zinc-400 px-2 py-1.5 text-left font-bold">Class</th>
                              <th className="border border-zinc-400 px-2 py-1.5 text-left font-bold w-14">Seat</th>
                              <th className="border border-zinc-400 px-2 py-1.5 text-left font-bold w-32">Signature</th>
                              <th className="border border-zinc-400 px-2 py-1.5 text-left font-bold w-20">Remarks</th>
                            </tr>
                          </thead>
                          <tbody>
                            {allSeats.map((s, i) => (
                              <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-zinc-50"}>
                                <td className="border border-zinc-300 px-2 py-1.5 mono">{i + 1}</td>
                                <td className="border border-zinc-300 px-2 py-1.5 font-black mono text-[12px]">{s.admissionNo}</td>
                                <td className="border border-zinc-300 px-2 py-1.5 font-medium">{s.studentName}</td>
                                <td className="border border-zinc-300 px-2 py-1.5">{s.className}</td>
                                <td className="border border-zinc-300 px-2 py-1.5 mono font-bold">{s.pos}</td>
                                <td className="border border-zinc-300 px-2 py-1.5" />
                                <td className="border border-zinc-300 px-2 py-1.5" />
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Door label */}
                    <div className="border-t-4 border-zinc-900 bg-zinc-900 px-7 py-4 text-white">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[9px] uppercase tracking-widest text-zinc-400">Door Label</div>
                          <div className="text-[24px] font-black leading-tight">{arr.hallName}</div>
                        </div>
                        <div className="text-center">
                          <div className="text-[40px] font-black mono leading-none">{allSeats.length}</div>
                          <div className="text-[10px] uppercase text-zinc-400">Students</div>
                        </div>
                        <div className="flex flex-wrap gap-2 max-w-[160px]">
                          {Object.keys(arr.classBreakdown).map(cls => {
                            const cd = classes.find(c => c.name === cls);
                            if (!cd || hiddenPrintClasses.has(cd.id)) return null;
                            return <div key={cls} className="h-8 w-8 rounded-lg" style={{ background: cd.color }} title={cls} />;
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <nav className="no-print fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 gap-0.5 rounded-full border border-zinc-800 bg-zinc-950/90 p-1 shadow-2xl backdrop-blur md:hidden">
        {["setup", "classes", "halls", "generate", "print"].map(k => (
          <button key={k} onClick={() => setStep(k as any)} className={`rounded-full px-3 py-1.5 text-[11px] capitalize ${step === k ? "bg-white text-black font-medium" : "text-zinc-400"}`}>{k}</button>
        ))}
      </nav>

      <footer className="no-print border-t border-zinc-900 py-6 text-center text-[11px] text-zinc-700 mt-8">
        ExamSeat Pro • 2-seat gap • Admission-based • Data stays in your browser
      </footer>
    </div>
  );
}
