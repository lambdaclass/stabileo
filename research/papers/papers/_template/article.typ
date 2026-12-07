// Shared publication template for flagship analytical & computational papers
// in research-structural-engineering (compiled reproducibly via Nix + Typst).

#let navy = rgb("#1B3A5C")
#let accent = rgb("#2B5B84")
#let slate = rgb("#334155")
#let slate-rule = rgb("#94A3B8")
#let tint = rgb("#F4F7FA")
#let statement-tint = rgb("#F6F8FB")
#let callout-tint = rgb("#F8FAFC")
#let rule-gray = rgb("#CBD5E1")
#let muted = luma(95)

// Clean, consistently sized outlined QED square.
#let qed-mark = box(width: 0.52em, height: 0.52em, stroke: 0.65pt + luma(35))

// Auto-fit helper: renders content at 100% native size unless wider than available width,
// in which case it scales down smoothly with reflow so nothing ever overflows page margins.
#let fit-width(max-w, content) = context {
  let m = measure(content)
  if m.width > max-w and m.width > 0pt {
    let ratio = calc.max(0.62, (max-w / m.width) * 0.99)
    scale(x: ratio * 100%, y: ratio * 100%, reflow: true, content)
  } else {
    content
  }
}

#let num-eq(num, body) = block(above: 0.80em, below: 0.80em, width: 100%, breakable: false)[
  #layout(avail => context {
    let tag-content = text(size: 9.4pt)[(#num)]
    let tag-w = measure(tag-content).width
    let eq-max = avail.width - tag-w - 14pt
    grid(
      columns: (1fr, auto),
      align: (center + horizon, right + horizon),
      column-gutter: 10pt,
      fit-width(eq-max, body),
      tag-content,
    )
  })
]

#let callout(label-text, body, fill-color: tint, border-color: navy) = block(
  above: 0.95em,
  below: 0.95em,
  inset: (left: 0.85em, right: 0.75em, y: 0.65em),
  fill: fill-color,
  stroke: (left: 2.0pt + border-color),
  radius: (right: 2.5pt),
  width: 100%,
  breakable: true,
)[
  #text(fill: border-color, weight: "bold")[#label-text] #body
]

// Formal mathematical environment (Theorem, Proposition, Lemma, Corollary, Conjecture).
// Restrained ARMA-style left accent + subtle tint, fully breakable across pages.
#let statement-block(label-text, body) = block(
  above: 1.00em,
  below: 1.00em,
  inset: (left: 0.90em, right: 0.75em, y: 0.65em),
  fill: statement-tint,
  stroke: (left: 1.8pt + navy),
  radius: (right: 2pt),
  width: 100%,
  breakable: true,
)[
  #text(fill: navy, weight: "bold", hyphenate: false)[#label-text] #body
]

// Lighter editorial framing for Remarks and Assumptions.
#let remark-block(label-text, body) = block(
  above: 0.90em,
  below: 0.90em,
  inset: (left: 0.85em, right: 0.35em, y: 0.35em),
  stroke: (left: 1.2pt + slate-rule),
  width: 100%,
  breakable: true,
)[
  #text(fill: slate, weight: "bold", hyphenate: false)[#label-text] #body
]

// Proof environment with crisp flush-right outlined QED square.
#let proof-block(label-text: "Proof.", ends-with-block: false, body) = block(
  above: 0.55em,
  below: 1.00em,
  width: 100%,
  breakable: true,
)[
  #if ends-with-block [
    #emph(label-text) #body
    #block(above: 0.25em, below: 0pt, width: 100%, breakable: false)[
      #align(right)[#qed-mark]
    ]
  ] else [
    #emph(label-text) #body #h(1fr) #qed-mark
  ]
]

// Captioned table helper: binds top caption structurally to table via sticky block
// so captions can never orphan at a page break; short tables can opt into breakable: false
// so they never split leaving a 1-row orphan or uncaptioned continuation.
#let captioned-table(breakable: true, caption-text, body) = {
  if breakable {
    block(above: 1.05em, below: 0.42em, sticky: true, width: 100%)[
      #set text(size: 8.7pt, fill: luma(35))
      #set par(justify: true, leading: 0.48em)
      #caption-text
    ]
    block(above: 0pt, below: 1.05em, width: 100%, breakable: true)[
      #body
    ]
  } else {
    block(above: 1.05em, below: 1.05em, width: 100%, breakable: false)[
      #block(above: 0pt, below: 0.42em, width: 100%)[
        #set text(size: 8.7pt, fill: luma(35))
        #set par(justify: true, leading: 0.48em)
        #caption-text
      ]
      #body
    ]
  }
}

#let article(
  title: [],
  short-title: none,
  authors: [Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]],
  affiliations: (
    [#super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina],
    [#super[2]Stabileo · #super[\*]Corresponding author: `mail@fcarrone.com`],
  ),
  venue: none,
  abstract: none,
  abstract-label: "Abstract.",
  keywords: none,
  msc: none,
  body,
) = {
  let running = if short-title != none { short-title } else { title }

  set document(
    title: if type(short-title) == str { short-title } else { "Structural Mechanics Research Paper" },
    author: ("Federico Carrone", "Bautista Chesta", "Diego Kingston"),
  )

  set page(
    paper: "us-letter",
    margin: (x: 0.80in, y: 0.82in),
    numbering: "1",
    header: context {
      if counter(page).get().first() > 1 {
        set text(size: 8.2pt, fill: muted, style: "italic")
        grid(
          columns: (1fr, auto),
          align: (left, right),
          gutter: 1em,
          [#running],
          [#counter(page).display()],
        )
        v(-0.55em)
        line(length: 100%, stroke: 0.45pt + rule-gray)
      }
    },
    footer: context {
      if counter(page).get().first() == 1 {
        align(center)[#text(size: 8.5pt, fill: muted)[1]]
      }
    },
  )

  set text(font: "New Computer Modern", size: 9.8pt, fill: luma(20), lang: "en")
  set par(justify: true, leading: 0.62em, spacing: 0.96em)
  set heading(numbering: none)
  set math.equation(numbering: none)
  set enum(indent: 0.85em, spacing: 0.60em)
  set list(indent: 0.85em, spacing: 0.60em)

  show raw.where(block: false): set text(font: ("New Computer Modern Mono", "DejaVu Sans Mono"), size: 8.6pt)
  show raw.where(block: true): it => block(
    fill: callout-tint,
    stroke: 0.5pt + rule-gray,
    inset: 0.7em,
    radius: 2.5pt,
    width: 100%,
    breakable: true,
  )[
    #set text(font: ("New Computer Modern Mono", "DejaVu Sans Mono"), size: 8.0pt)
    #set par(justify: false, leading: 0.46em)
    #it
  ]

  show heading.where(level: 1): it => block(above: 1.55em, below: 0.62em, sticky: true)[
    #set text(size: 11.6pt, weight: "bold", fill: navy)
    #it
  ]
  show heading.where(level: 2): it => block(above: 1.22em, below: 0.48em, sticky: true)[
    #set text(size: 10.3pt, weight: "bold", fill: accent)
    #it
  ]
  show heading.where(level: 3): it => block(above: 0.95em, below: 0.36em, sticky: true)[
    #set text(size: 9.8pt, weight: "bold", fill: luma(35))
    #it
  ]

  show figure.where(kind: image): set block(above: 1.10em, below: 1.15em, breakable: false)
  show figure.where(kind: table): set block(above: 0.85em, below: 0.95em, breakable: true)
  show figure.caption: it => {
    set text(size: 8.6pt, fill: luma(45))
    set par(justify: true, leading: 0.50em)
    it
  }
  show figure.where(kind: table): set figure.caption(position: top)

  show table: it => {
    set text(size: 7.8pt)
    set par(justify: false, leading: 0.44em)
    layout(avail => context {
      let m = measure(width: avail.width, it)
      if m.width > avail.width and m.width > 0pt {
        let ratio = calc.max(0.62, (avail.width / m.width) * 0.99)
        align(center)[#scale(x: ratio * 100%, y: ratio * 100%, reflow: true, block(width: auto)[#it])]
      } else {
        align(center)[#it]
      }
    })
  }
  set table(
    inset: (x: 4.4pt, y: 3.6pt),
    stroke: (x, y) => if y == 0 {
      (top: 1.1pt + navy, bottom: 0.65pt + navy)
    } else {
      (bottom: 0.35pt + rule-gray)
    },
    fill: (_, y) => if y == 0 { tint } else { none },
  )

  show link: set text(fill: accent)
  show cite: set text(fill: accent)
  show bibliography: it => {
    set text(size: 8.8pt)
    set par(leading: 0.50em, spacing: 0.65em)
    it
  }

  // Title banner
  align(center)[
    #set par(justify: false)
    #block(width: 98%)[
      #set text(hyphenate: false)
      #text(size: 14.6pt, weight: "bold", fill: navy)[#title]
    ]
    #v(0.55em)
    #text(size: 10.6pt, fill: luma(25))[#authors]
    #if affiliations != none and affiliations.len() > 0 [
      #v(0.28em)
      #set text(size: 8.7pt, style: "italic", fill: muted)
      #set par(leading: 0.45em)
      #for (idx, aff) in affiliations.enumerate() [
        #if idx > 0 [\ ]
        #aff
      ]
    ]
    #if venue != none [
      #v(0.24em)
      #text(size: 8.5pt, style: "italic", fill: luma(110))[#venue]
    ]
    #v(0.75em)
  ]

  // Abstract, Keywords & MSC card
  if abstract != none {
    block(
      inset: (x: 1.25em, y: 0.85em),
      fill: tint,
      stroke: (y: 0.85pt + navy),
      width: 100%,
      breakable: true,
    )[
      #set text(size: 9.0pt)
      #set par(justify: true, leading: 0.54em, spacing: 0.72em)
      *#abstract-label* #abstract
      #if keywords != none [
        #v(0.35em)
        *Keywords:* #keywords
      ]
      #if msc != none [
        #v(0.22em)
        *MSC 2020:* #msc
      ]
    ]
    v(0.90em)
  }

  body
}
