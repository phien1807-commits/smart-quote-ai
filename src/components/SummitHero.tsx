"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";

export interface SummitHeroLabels {
  word: string;
  tag: string;
  where: string;
  bring: string;
  meet: string;
  gear: string;
}

export const defaultLabels: SummitHeroLabels = {
  word: "정상을 향해",
  tag: "원정 08　/　알프스",
  where: "어디서 만나나요?",
  bring: "무엇을 준비하나요?",
  meet: "오전 6시 북쪽 산장에서 만나요.",
  gear: "바람막이와 물, 등산화가 필요해요.",
};

export interface SummitHeroProps {
  labels?: SummitHeroLabels;
  lang?: string;
  className?: string;
}

export default function SummitHero({
  labels = defaultLabels,
  lang = "ko",
  className = "",
}: SummitHeroProps) {
  const [open, toggle] = useState(-1);
  const items = [
    { q: labels.where, a: labels.meet },
    { q: labels.bring, a: labels.gear },
  ];

  return (
    <div
      className={`fg-summithero${className ? ` ${className}` : ""}`}
      lang={lang}
    >
      <div className="scene14">
        <section>
          <div className="tag14">{labels.tag}</div>
          <strong>{labels.word}</strong>
          {items.map((item, i) => (
            <div key={item.q}>
              <button
                type="button"
                className="spread14"
                aria-expanded={open === i}
                onClick={() => toggle(open === i ? -1 : i)}
              >
                <span>{item.q}</span>
                {open === i ? (
                  <Minus aria-hidden="true" />
                ) : (
                  <Plus aria-hidden="true" />
                )}
              </button>
              {open === i && <p>{item.a}</p>}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
