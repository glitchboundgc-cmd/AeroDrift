"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Download, Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";

type HeroSlide = {
  id: string;
  image: string;
  alt: string;
  eyebrow: string;
  title: string;
  description: string;
  credit?: {
    href: string;
    licenseHref: string;
    text: string;
    license: string;
  };
};

const slides: HeroSlide[] = [
  {
    id: "boarding",
    image: "/plane-boarding.jpg",
    alt: "Passengers boarding a Delta Air Lines airplane through a jet bridge.",
    eyebrow: "A new journey is calling",
    title: "Your next adventure is boarding.",
    description: "Find your flight, pick your seat, and get ready for somewhere new.",
    credit: {
      href: "https://commons.wikimedia.org/wiki/File:Boarding_Delta_Air_Lines_Airbus_A321neo_N503DZ_August_2022.jpg",
      licenseHref: "https://creativecommons.org/licenses/by/4.0/",
      text: "“Boarding Delta Air Lines Airbus A321neo N503DZ” by 4300streetcar / Wikimedia Commons",
      license: "CC BY 4.0",
    },
  },
  {
    id: "beach",
    image: "/travel-stories/beach-together.jpg",
    alt: "Two friends sharing a joyful day by the ocean.",
    eyebrow: "Make time for each other",
    title: "Make memories together.",
    description: "Trade the routine for warm sand, sea air, and time together.",
  },
  {
    id: "map",
    image: "/travel-stories/backpacker-map.jpg",
    alt: "A traveler checking a paper map beside a blue sea.",
    eyebrow: "Find your own way",
    title: "Let curiosity lead.",
    description: "Take the map less traveled. Your next story is waiting.",
  },
  {
    id: "lake",
    image: "/travel-stories/lakeside-escape.jpg",
    alt: "Travelers sharing a map beside a calm alpine lake.",
    eyebrow: "Find a view worth sharing",
    title: "A change of scenery does wonders.",
    description: "Discover a lakeside town, share a long lunch, and bring home a story.",
  },
  {
    id: "tropical",
    image: "/travel-stories/tropical-escape.jpg",
    alt: "A wooden boat resting beside a bright tropical beach and turquoise water.",
    eyebrow: "Take time to unwind",
    title: "Trade the everyday for blue water.",
    description: "Find a sunlit shore and make room for an easy escape.",
  },
  {
    id: "khao-sok",
    image: "/travel-stories/khao-sok-boat.avif",
    alt: "A traveler on a boat looking toward limestone mountains in Khao Sok National Park, Thailand.",
    eyebrow: "Discover Thailand",
    title: "Find your quiet place on the water.",
    description: "Drift past the limestone peaks of Khao Sok and let the view stay with you.",
  },
];

const AUTOPLAY_INTERVAL_MS = 6500;

export function TravelHeroSlideshow({ onSearchFlights }: { onSearchFlights: () => void }) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const slide = slides[activeSlide];

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setActiveSlide((current) => (current + 1) % slides.length);
      }
    }, AUTOPLAY_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [paused]);

  const changeSlide = (direction: -1 | 1) => {
    setActiveSlide((current) => (current + direction + slides.length) % slides.length);
  };

  return (
    <section aria-label="Travel inspiration" aria-roledescription="carousel" className="mx-auto w-full max-w-[1240px] px-5 pt-4 sm:px-8 sm:pt-6">
      <div className="relative isolate min-h-[400px] overflow-hidden rounded-2xl bg-forest-deep sm:min-h-[460px] sm:rounded-3xl lg:min-h-[500px]">
        {slides.map((item, index) => (
          <Image
            key={item.id}
            src={item.image}
            alt={index === activeSlide ? item.alt : ""}
            aria-hidden={index !== activeSlide}
            fill
            priority={index === 0}
            loading={index === 0 ? undefined : "lazy"}
            sizes="(max-width: 1272px) 100vw, 1240px"
            className={`object-cover object-[center_57%] transition-opacity duration-700 ease-in-out motion-reduce:transition-none ${
              index === activeSlide ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-[#102b27]/90 via-[#102b27]/60 to-[#102b27]/10" />

        <div
          role="group"
          aria-roledescription="slide"
          aria-label={`${activeSlide + 1} of ${slides.length}`}
          className="relative z-10 flex min-h-[400px] items-center p-7 sm:min-h-[460px] sm:p-12 lg:min-h-[500px] lg:p-16"
        >
          <div key={slide.id} className="animate-rise max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/75">{slide.eyebrow}</p>
            <h1 className="mt-4 font-display text-4xl font-bold leading-[1.05] tracking-[-0.06em] text-white sm:text-5xl lg:text-6xl">
              {slide.title}
            </h1>
            <p className="mt-5 max-w-lg text-sm leading-6 text-white/80 sm:text-base sm:leading-7">
              {slide.description}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onSearchFlights}
                className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-forest px-5 text-sm font-bold text-white transition hover:bg-forest-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-forest-deep"
              >
                Search flights
                <ArrowRight aria-hidden="true" size={16} />
              </button>
              <Link
                href="/download"
                className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/50 bg-ink/25 px-5 text-sm font-bold text-white transition hover:bg-ink/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-forest-deep"
              >
                Get the app
                <Download aria-hidden="true" size={16} />
              </Link>
            </div>

            <div className="mt-7 flex items-center gap-2 max-[360px]:gap-1" role="group" aria-label="Slideshow controls">
              <button
                type="button"
                onClick={() => changeSlide(-1)}
                aria-label="Show previous photo"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/35 bg-ink/20 text-white transition hover:bg-ink/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-[360px]:h-8 max-[360px]:w-8"
              >
                <ChevronLeft aria-hidden="true" size={18} />
              </button>
              <button
                type="button"
                onClick={() => changeSlide(1)}
                aria-label="Show next photo"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/35 bg-ink/20 text-white transition hover:bg-ink/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-[360px]:h-8 max-[360px]:w-8"
              >
                <ChevronRight aria-hidden="true" size={18} />
              </button>

              <div className="ml-1 flex items-center gap-1.5 max-[360px]:ml-0 max-[360px]:gap-1" role="group" aria-label="Choose a photo">
                {slides.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSlide(index)}
                    aria-label={`Show photo ${index + 1}: ${item.eyebrow}`}
                    aria-current={index === activeSlide ? "true" : undefined}
                    className={`h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-forest-deep max-[360px]:h-1.5 ${
                      index === activeSlide ? "w-6 bg-white max-[360px]:w-4" : "w-2 bg-white/55 hover:bg-white/85 max-[360px]:w-1.5"
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => setPaused((current) => !current)}
                aria-label={paused ? "Play slideshow" : "Pause slideshow"}
                className="ml-1 flex h-10 w-10 items-center justify-center rounded-full border border-white/35 bg-ink/20 text-white transition hover:bg-ink/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-[360px]:ml-0 max-[360px]:h-8 max-[360px]:w-8"
              >
                {paused
                  ? <Play aria-hidden="true" size={15} />
                  : <Pause aria-hidden="true" size={15} />}
              </button>
            </div>
          </div>
        </div>
      </div>
      {slide.credit && (
        <p className="mt-2 max-w-full px-1 text-right text-[9px] leading-4 text-muted">
          {slide.credit.text} ·{" "}
          <a href={slide.credit.href} target="_blank" rel="noreferrer" className="underline underline-offset-2">
            source
          </a>
          {" · "}
          <a href={slide.credit.licenseHref} target="_blank" rel="noreferrer" className="underline underline-offset-2">
            {slide.credit.license}
          </a>
          {" · cropped"}
        </p>
      )}
    </section>
  );
}
