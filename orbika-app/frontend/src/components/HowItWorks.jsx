export default function HowItWorks() {
  const steps = [
    {
      num: "01",
      tag: "Comercio local",
      title: "El barrio comparte lo bueno",
      desc: "Panaderías, huertos y tiendas publican alimentos frescos que merecen llegar a otra mesa.",
      note: "Hecho por negocios de Tacna",
      ilustracion: (
        <svg viewBox="0 0 240 190" className="relative z-10 h-full w-full" aria-hidden="true">
          <path d="M25 165h190" fill="none" stroke="#1E3A2B" strokeLinecap="round" strokeWidth="4" />
          <path d="M48 76h144v83H48z" fill="#FBF9F2" stroke="#1E3A2B" strokeLinejoin="round" strokeWidth="4" />
          <path d="m39 76 14-39h134l14 39H39Z" fill="#D98C2B" stroke="#1E3A2B" strokeLinejoin="round" strokeWidth="4" />
          <path d="M68 38v38m35-38v38m35-38v38m35-38v38" fill="none" stroke="#FBF9F2" strokeWidth="8" />
          <path d="M48 76h144" fill="none" stroke="#1E3A2B" strokeWidth="4" />
          <path d="M67 101h42v35H67z" fill="#DDE4D2" stroke="#1E3A2B" strokeLinejoin="round" strokeWidth="3" />
          <path d="M79 136v-18a9 9 0 0 1 18 0v18" fill="#C1502E" />
          <path d="M132 104h38v55h-38z" fill="#E8C278" stroke="#1E3A2B" strokeLinejoin="round" strokeWidth="3" />
          <path d="M142 159v-27a9 9 0 0 1 18 0v27" fill="#FBF9F2" stroke="#1E3A2B" strokeWidth="3" />
          <circle cx="57" cy="93" r="5" fill="#C1502E" />
          <path d="M52 93c-8-7-8-14-2-17 7 3 8 9 2 17Z" fill="#55734F" />
          <path d="M191 48c11-12 21-7 18 4-2 7-11 12-18 12-1-7-1-12 0-16Z" fill="#55734F" />
        </svg>
      ),
    },
    {
      num: "02",
      tag: "Tu oportunidad",
      title: "Tú eliges, guardas y ahorras",
      desc: "Encuentra ofertas cerca de ti y reserva en pocos pasos. La sorpresa del día puede estar a la vuelta de casa.",
      note: "Precios que dan gusto",
      ilustracion: (
        <svg viewBox="0 0 240 190" className="relative z-10 h-full w-full" aria-hidden="true">
          <path d="M43 69h154l-13 100H56L43 69Z" fill="#DDE4D2" stroke="#1E3A2B" strokeLinejoin="round" strokeWidth="4" />
          <path d="m82 72 8-31c4-17 18-21 29-19 12 2 18 13 19 29" fill="none" stroke="#1E3A2B" strokeLinecap="round" strokeWidth="6" />
          <path d="M90 119c-2-22 8-42 23-45 12-2 18 8 18 24l-4 40" fill="#D98C2B" stroke="#1E3A2B" strokeLinejoin="round" strokeWidth="3" />
          <path d="M123 96c4-24 18-38 30-34 10 4 9 19 1 32l-18 25" fill="#55734F" stroke="#1E3A2B" strokeLinejoin="round" strokeWidth="3" />
          <path d="M70 128c14-8 29-8 44 0" fill="none" stroke="#C1502E" strokeLinecap="round" strokeWidth="5" />
          <circle cx="166" cy="52" r="25" fill="#C1502E" stroke="#1E3A2B" strokeWidth="3" />
          <path d="m166 35 5 11 12 2-9 8 2 12-10-6-10 6 2-12-9-8 12-2 5-11Z" fill="#F4F1E6" />
          <path d="M43 169h154" fill="none" stroke="#1E3A2B" strokeLinecap="round" strokeWidth="4" />
          <path d="M53 78c-9 3-14 8-17 16m149-25c8-4 16-3 23 1" fill="none" stroke="#C1502E" strokeLinecap="round" strokeWidth="3" strokeDasharray="2 7" />
        </svg>
      ),
    },
    {
      num: "03",
      tag: "Impacto real",
      title: "Lo rico llega a tu mesa",
      desc: "Recoge tu pedido o coordina la entrega. Cada rescate cuida tu bolsillo y evita que comida buena se desperdicie.",
      note: "Una comunidad que aprovecha",
      ilustracion: (
        <svg viewBox="0 0 240 190" className="relative z-10 h-full w-full" aria-hidden="true">
          <path d="M54 84a70 70 0 0 1 124-23" fill="none" stroke="#55734F" strokeLinecap="round" strokeWidth="8" />
          <path d="m167 43 16 15-22 4" fill="none" stroke="#55734F" strokeLinecap="round" strokeLinejoin="round" strokeWidth="8" />
          <path d="M186 112a70 70 0 0 1-124 23" fill="none" stroke="#C1502E" strokeLinecap="round" strokeWidth="8" />
          <path d="m73 153-16-15 22-4" fill="none" stroke="#C1502E" strokeLinecap="round" strokeLinejoin="round" strokeWidth="8" />
          <path d="M77 91c0-6 6-10 13-10h59c7 0 13 4 13 10l-7 34H84l-7-34Z" fill="#FBF9F2" stroke="#1E3A2B" strokeLinejoin="round" strokeWidth="4" />
          <path d="M83 112h73" fill="none" stroke="#1E3A2B" strokeWidth="3" />
          <path d="M94 80c-3-15 4-25 13-25 11 0 14 13 10 25" fill="#D98C2B" stroke="#1E3A2B" strokeWidth="3" />
          <path d="M123 79c0-18 9-30 20-29 10 1 12 13 6 29" fill="#55734F" stroke="#1E3A2B" strokeWidth="3" />
          <path d="M104 139c7 7 17 10 28 8" fill="none" stroke="#1E3A2B" strokeLinecap="round" strokeWidth="4" />
          <path d="M169 112c8-1 14 3 16 10m-125-34c-8-1-14 3-16 10" fill="none" stroke="#D98C2B" strokeLinecap="round" strokeWidth="4" />
        </svg>
      ),
    },
  ];

  return (
    <section className="relative overflow-hidden bg-paper-warm py-16 sm:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute -left-28 top-0 h-80 w-80 rounded-full bg-amber/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-36 right-0 h-96 w-96 rounded-full bg-sage/30 blur-3xl" />
      <div className="relative mx-auto max-w-6xl px-4">
        <header className="mb-8 grid items-end gap-4 sm:mb-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-card/80 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-forest shadow-sm">
              <span className="h-2 w-2 rounded-full bg-terra" />
              La ruta del rescate
            </span>
            <h2 className="mt-4 max-w-2xl font-serif text-4xl font-bold leading-[1.05] text-forest-deep sm:text-5xl">
              De tu barrio,
              <span className="block font-medium italic text-terra">a tu mesa.</span>
            </h2>
          </div>
          <p className="max-w-lg text-sm leading-7 text-ink-soft sm:text-base lg:pb-2">
            Una red sencilla que conecta los alimentos de hoy con quienes los van a disfrutar. Así todos ganamos: los negocios locales, tu bolsillo y Tacna.
          </p>
        </header>

        <div className="relative grid gap-8 md:grid-cols-3 md:gap-6">
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute left-10 right-10 top-28 hidden h-40 w-[calc(100%-5rem)] overflow-visible md:block"
            viewBox="0 0 1200 160"
            preserveAspectRatio="none"
          >
            <path
              d="M20 88C180 88 190 24 370 44s205 100 390 67 210-82 420-42"
              fill="none"
              stroke="#C1502E"
              strokeDasharray="2 12"
              strokeLinecap="round"
              strokeOpacity=".35"
              strokeWidth="4"
            />
          </svg>

          {steps.map((step, index) => (
            <article
              key={step.num}
              className={`relative z-10 ${index === 1 ? "md:pt-12" : ""}`}
            >
              <div className="relative mx-auto flex h-56 max-w-[320px] items-center justify-center">
                <div
                  aria-hidden="true"
                  className={`absolute h-44 w-52 rotate-[-8deg] rounded-[45%_55%_42%_58%] ${
                    index === 1 ? "bg-amber/25" : index === 2 ? "bg-sage/55" : "bg-terra/15"
                  }`}
                />
                <span className="absolute left-3 top-4 z-20 -rotate-6 font-serif text-5xl font-bold text-forest/80">
                  {step.num}
                </span>
                <div className="relative h-44 w-56 transition-transform duration-300 hover:-translate-y-2">
                  {step.ilustracion}
                </div>
                <span aria-hidden="true" className="absolute right-8 top-8 h-3 w-3 rounded-full bg-amber" />
                <span aria-hidden="true" className="absolute bottom-7 left-8 h-2 w-2 rounded-full bg-terra" />
              </div>

              <div className="mx-auto max-w-[320px] px-2 pt-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-moss">
                  {step.tag}
                </span>
                <h3 className="mt-2 font-serif text-2xl font-bold leading-tight text-forest-deep">
                  {step.title}
                </h3>
                <p className="mt-3 text-sm leading-6 text-ink-soft">
                  {step.desc}
                </p>
                <div className="mt-4 inline-flex -rotate-1 items-center gap-2 rounded-full border border-forest/15 bg-card/75 px-3 py-1.5 text-xs font-semibold text-forest">
                  <span className="h-1.5 w-1.5 rounded-full bg-terra" />
                  {step.note}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
