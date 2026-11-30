import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartHandshake,
  HelpCircle,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  PackageSearch,
  Phone,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isJsonResponse } from '../services/cloudStorefront';
import type {
  CustomerReview,
  LeadershipMember,
  Order,
  Product,
  SiteSettings,
} from '../types/store';
import { formatBDT, formatShortDate } from '../utils/format';
import { ProductVisual } from './ProductVisual';
import { ReviewsSection } from './ReviewsSection';

function getInitials(name: string): string {
  const parts = name
    .replace(/^(Mr|Mrs|Ms|Dr|Master)\.?\s+/i, '')
    .trim()
    .split(/\s+/);
  if (parts.length === 0) return 'MC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function LeadershipPortrait({
  member,
  featured = false,
}: {
  member: LeadershipMember;
  featured?: boolean;
}) {
  const [imgErr, setImgErr] = useState(false);

  if (member.photoUrl && !imgErr) {
    return (
      <div
        className={`relative overflow-hidden bg-[#F3F4F6] border border-neutral-200 ${
          featured ? 'aspect-[4/4.5]' : 'aspect-[4/4.2]'
        }`}
      >
        <img
          src={member.photoUrl}
          alt={`${member.name} — ${member.role}`}
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className="w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-105"
        />
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#1E1E24]/70 to-transparent pointer-events-none" />
        {member.sinceYear && (
          <span className="absolute bottom-3 left-3 bg-white/95 text-[#1E1E24] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] border border-neutral-200">
            {member.sinceYear}
          </span>
        )}
      </div>
    );
  }

  const isChairman = member.tier === 'chairman';
  const isDirector = member.tier === 'director';

  return (
    <div
      className={`relative overflow-hidden border border-neutral-200 flex flex-col items-center justify-center text-center p-6 ${
        featured ? 'aspect-[4/4.5]' : 'aspect-[4/4.2]'
      } ${
        isChairman
          ? 'bg-gradient-to-br from-[#1E1E24] via-[#2A262B] to-[#3A1A1E] text-white'
          : isDirector
            ? 'bg-gradient-to-br from-[#23262F] via-[#1E1E24] to-[#2C1A1D] text-white'
            : 'bg-gradient-to-br from-[#F8F9FA] via-white to-[#EFEFF2] text-[#1E1E24]'
      }`}
    >
      {/* Subtle architectural weave pattern */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-15 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '18px 18px',
        }}
      />

      <div
        className={`relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center border-2 transition-transform duration-500 group-hover:scale-105 ${
          isChairman || isDirector
            ? 'border-[#C89D66]/70 bg-white/5 text-white'
            : 'border-[#8B1E24]/30 bg-white text-[#8B1E24]'
        }`}
      >
        <span className="font-serif text-3xl sm:text-4xl font-semibold tracking-wider">
          {getInitials(member.name)}
        </span>
      </div>

      <div className="relative z-10 mt-5 space-y-1">
        <span
          className={`inline-block text-[10px] font-bold uppercase tracking-[0.2em] ${
            isChairman || isDirector ? 'text-[#E0B97E]' : 'text-[#8B1E24]'
          }`}
        >
          {member.sinceYear || (isChairman ? 'Founder · 1983' : 'Leadership')}
        </span>
        <p
          className={`text-xs uppercase tracking-[0.14em] opacity-80 ${
            isChairman || isDirector ? 'text-neutral-300' : 'text-[#6C757D]'
          }`}
        >
          {member.role}
        </p>
      </div>
    </div>
  );
}

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0 },
};

export function AboutPage({
  settings,
  products,
  reviews,
  onNavigateShop,
  onNavigateBranches,
  onNavigateContact,
  onReviewSubmitted,
}: {
  settings: SiteSettings;
  products: Product[];
  reviews: CustomerReview[];
  onNavigateShop: () => void;
  onNavigateBranches?: () => void;
  onNavigateContact: () => void;
  onReviewSubmitted: (review: CustomerReview) => void;
}) {
  const leaders = (settings.leadershipTeam || []).filter(
    (m) => m.tier === 'chairman' || m.tier === 'director'
  );
  const teamMembers = (settings.leadershipTeam || []).filter((m) => m.tier === 'team');
  const storyParagraphs =
    settings.aboutStoryParagraphs && settings.aboutStoryParagraphs.length > 0
      ? settings.aboutStoryParagraphs
      : [settings.aboutCopy];
  const whyPillars = settings.whyChooseUs || [];
  const stats = settings.aboutStats || [];

  const pillarIcons = [Sparkles, ShieldCheck, Users, HeartHandshake];

  return (
    <main className="bg-white overflow-x-hidden">
      {/* 1. Heritage Hero Banner */}
      <section className="relative bg-[#F8F9FA] border-b border-neutral-200 py-14 sm:py-20">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-3 border border-[#8B1E24]/30 bg-white px-3.5 py-1.5">
              <span className="w-2 h-2 bg-[#8B1E24]" />
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8B1E24]">
                Est. 1983 · Jashore Heritage
              </span>
            </div>

            <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#1E1E24] leading-[1.15] tracking-tight">
              {settings.aboutHeroHeadline}
            </h1>

            <p className="text-base sm:text-lg text-[#6C757D] leading-relaxed max-w-2xl">
              {settings.aboutHeroSubheadline}
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={onNavigateShop}
                className="px-7 py-3.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em] transition-all hover:-translate-y-0.5 shadow-sm"
              >
                Explore Our Collections
              </button>
              <button
                type="button"
                onClick={onNavigateBranches || onNavigateContact}
                className="px-7 py-3.5 border border-[#1E1E24] bg-white text-[#1E1E24] hover:bg-[#1E1E24] hover:text-white text-xs font-bold uppercase tracking-[0.14em] transition-all hover:-translate-y-0.5"
              >
                Visit Our Jashore Flagship Store
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.75, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 relative"
          >
            <div className="aspect-[4/4.2] bg-neutral-200 border border-neutral-200 overflow-hidden shadow-lg">
              {settings.aboutHeroImageUrl || settings.saleImageUrl ? (
                <img
                  src={settings.aboutHeroImageUrl || settings.saleImageUrl}
                  alt="Modern Cloth Store Jashore Flagship Showroom"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#2B2D36] to-[#17171C] flex items-center justify-center">
                  <span className="text-xs uppercase tracking-[0.2em] text-neutral-400">
                    Jashore Flagship Showroom
                  </span>
                </div>
              )}
            </div>
            <motion.div
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.35 }}
              className="hidden sm:block absolute -bottom-5 -left-5 bg-[#1E1E24] text-white px-6 py-4 shadow-xl border border-neutral-700"
            >
              <span className="font-mono text-2xl font-bold text-[#E0B97E] block tabular-nums">
                43+ Years
              </span>
              <span className="text-[11px] uppercase tracking-[0.16em] text-neutral-300">
                Trusted by Jashore Since 1983
              </span>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* 2. Our Story: Woven with Grit and Grace */}
      <section className="py-16 sm:py-20 border-b border-neutral-200 bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <motion.div
              variants={fadeUp}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55 }}
              className="lg:col-span-4 lg:sticky lg:top-28 space-y-5"
            >
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B1E24]">
                The Dutta Family Legacy
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E1E24] leading-tight">
                {settings.aboutStoryTitle}
              </h2>
              <blockquote className="border-l-2 border-[#8B1E24] pl-4 py-1 text-sm italic text-[#6C757D] leading-relaxed">
                “Integrity in every yard measured, and the warmth of a familiar face—that is the
                promise that started on a Jashore roadside in 1983.”
              </blockquote>
              <div className="pt-2 flex items-center gap-3 text-xs font-semibold text-[#1E1E24]">
                <MapPin className="w-4 h-4 text-[#8B1E24] shrink-0" />
                <span>{settings.hqAddress}</span>
              </div>
            </motion.div>

            <div className="lg:col-span-8 space-y-5">
              {storyParagraphs.map((para, idx) => (
                <motion.p
                  key={idx}
                  variants={fadeUp}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.5, delay: idx * 0.08 }}
                  className={`leading-relaxed ${
                    idx === 0
                      ? 'font-serif text-xl sm:text-2xl text-[#1E1E24] font-medium pb-2 border-b border-neutral-100'
                      : 'text-[15px] sm:text-base text-[#6C757D]'
                  }`}
                >
                  {para}
                </motion.p>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Leadership: Two Generations of Vision + Store Team */}
      <section className="py-16 sm:py-20 bg-[#F8F9FA] border-b border-neutral-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="max-w-2xl"
          >
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B1E24] mb-2">
              Leadership &amp; People
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E1E24] tracking-tight">
              Leadership: Two Generations of Vision
            </h2>
            <p className="text-[15px] text-[#6C757D] mt-2.5 leading-relaxed">
              Guided by our founder’s 1983 principles and carried forward by next-generation retail
              innovation alongside our master tailors and textile specialists.
            </p>
          </motion.div>

          {/* Chairman & Director Featured Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {leaders.map((leader, idx) => (
              <motion.article
                key={leader.id}
                variants={fadeUp}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.55, delay: idx * 0.12 }}
                className="group bg-white border border-neutral-200 grid grid-cols-1 sm:grid-cols-12 overflow-hidden hover:shadow-lg transition-shadow duration-300"
              >
                <div className="sm:col-span-5">
                  <LeadershipPortrait member={leader} featured />
                </div>
                <div className="sm:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8B1E24] block mb-1">
                      {leader.role}
                    </span>
                    <h3 className="font-serif text-2xl font-semibold text-[#1E1E24]">
                      {leader.name}
                    </h3>
                    <p className="text-sm text-[#6C757D] mt-3 leading-relaxed">{leader.bio}</p>
                  </div>
                  <div className="pt-3 border-t border-neutral-100 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#6C757D]">
                    <span>{leader.sinceYear}</span>
                    <span className="text-[#8B1E24]">Jashore Flagship</span>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>

          {/* Key Store & Atelier Team Members */}
          {teamMembers.length > 0 && (
            <div className="space-y-6 pt-4">
              <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
                <h3 className="text-sm font-bold uppercase tracking-[0.16em] text-[#1E1E24]">
                  Master Tailors &amp; Showroom Specialists
                </h3>
                <span className="text-xs text-[#6C757D]">Our Dedicated Team</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {teamMembers.map((member, idx) => (
                  <motion.article
                    key={member.id}
                    variants={fadeUp}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.45, delay: idx * 0.08 }}
                    className="group bg-white border border-neutral-200 flex flex-col overflow-hidden hover:-translate-y-1 hover:shadow-md transition-all duration-300"
                  >
                    <LeadershipPortrait member={member} />
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8B1E24] block">
                          {member.role}
                        </span>
                        <h4 className="font-serif text-lg font-semibold text-[#1E1E24] mt-1">
                          {member.name}
                        </h4>
                        <p className="text-xs text-[#6C757D] mt-2 leading-relaxed">{member.bio}</p>
                      </div>
                      {member.sinceYear && (
                        <span className="text-[11px] font-mono text-[#6C757D] pt-3 mt-3 border-t border-neutral-100 block">
                          {member.sinceYear}
                        </span>
                      )}
                    </div>
                  </motion.article>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. Our Journey: Milestones Through the Decades */}
      <section className="py-16 sm:py-20 border-b border-neutral-200 bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="max-w-2xl mb-12"
          >
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B1E24] mb-2">
              Since 1983
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E1E24] tracking-tight">
              {settings.historyHeadline}
            </h2>
            <p className="text-[15px] text-[#6C757D] mt-3 leading-relaxed">
              {settings.historyIntro}
            </p>
          </motion.div>

          <div className="relative">
            {/* Vertical Timeline Spine on Desktop/Mobile */}
            <div
              aria-hidden="true"
              className="absolute left-4 md:left-1/2 top-0 bottom-0 w-px bg-neutral-200 md:-translate-x-1/2"
            />

            <div className="space-y-8 md:space-y-10">
              {settings.milestones.map((m, idx) => {
                const isLeft = idx % 2 === 0;
                return (
                  <motion.div
                    key={`${m.year}-${idx}`}
                    variants={fadeUp}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.5, delay: idx * 0.08 }}
                    className={`relative flex flex-col md:flex-row items-start md:items-center ${
                      isLeft ? 'md:justify-start' : 'md:justify-end'
                    }`}
                  >
                    {/* Node dot */}
                    <span
                      aria-hidden="true"
                      className="absolute left-4 md:left-1/2 top-6 md:top-1/2 -translate-x-1/2 md:-translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#8B1E24] ring-4 ring-white z-10"
                    />

                    <article
                      className={`ml-11 md:ml-0 md:w-[calc(50%-2.25rem)] bg-[#F8F9FA] border border-neutral-200 p-6 hover:border-[#8B1E24]/50 transition-colors ${
                        isLeft ? 'md:mr-auto' : 'md:ml-auto'
                      }`}
                    >
                      <span className="font-mono text-base font-bold text-[#8B1E24] block mb-1.5 tabular-nums">
                        {m.year}
                      </span>
                      <h3 className="text-lg font-bold text-[#1E1E24] mb-2">{m.title}</h3>
                      <p className="text-sm text-[#6C757D] leading-relaxed">{m.description}</p>
                    </article>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Why Jashore Chooses Us */}
      <section className="py-16 sm:py-20 bg-[#F8F9FA] border-b border-neutral-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="max-w-2xl mb-12"
          >
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B1E24] mb-2">
              Our Promise
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E1E24]">
              Why Jashore Chooses Us
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {whyPillars.map((pillar, idx) => {
              const Icon = pillarIcons[idx % pillarIcons.length];
              return (
                <motion.div
                  key={pillar.title}
                  variants={fadeUp}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: idx * 0.08 }}
                  className="bg-white border border-neutral-200 p-7 flex items-start gap-5 hover:shadow-md transition-shadow"
                >
                  <div className="w-11 h-11 shrink-0 bg-[#8B1E24]/10 text-[#8B1E24] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#1E1E24] mb-2">{pillar.title}</h3>
                    <p className="text-sm text-[#6C757D] leading-relaxed">{pillar.description}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. By the Numbers */}
      <section className="py-16 bg-[#1E1E24] text-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 border-b border-white/10 pb-5"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#E0B97E] mb-1">
                By the Numbers
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-white">
                Four Decades in Motion
              </h2>
            </div>
            <span className="text-xs text-neutral-400 mt-2 sm:mt-0">
              Measured across Jashore since 1983
            </span>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {stats.map((st, idx) => (
              <motion.div
                key={st.value}
                variants={fadeUp}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                className="border border-white/15 bg-white/5 p-6 hover:border-[#8B1E24] transition-colors"
              >
                <span className="font-serif text-4xl font-bold text-[#E0B97E] block tabular-nums">
                  {st.value}
                </span>
                <p className="text-xs sm:text-sm text-neutral-300 mt-3 leading-relaxed">
                  {st.label}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Our Four-Step Tailoring Process */}
      <section className="bg-white py-16 border-b border-neutral-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="max-w-xl mb-10 flex items-start gap-3"
          >
            <Scissors className="w-6 h-6 text-[#8B1E24] shrink-0 mt-1" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8B1E24] mb-1">
                Made-to-Measure Craftsmanship
              </p>
              <h2 className="font-serif text-3xl font-semibold text-[#1E1E24]">
                Our Four-Step Tailoring Process
              </h2>
            </div>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {settings.tailoringSteps.map((st, idx) => (
              <motion.div
                key={st.step}
                variants={fadeUp}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                className="bg-[#F8F9FA] border border-neutral-200 p-6 flex flex-col justify-between hover:border-[#1E1E24] transition-colors"
              >
                <div>
                  <span className="font-mono text-sm font-bold text-[#8B1E24] block mb-3">
                    {st.step}.
                  </span>
                  <h3 className="text-base font-bold text-[#1E1E24] mb-2">{st.title}</h3>
                  <p className="text-sm text-[#6C757D] leading-relaxed">{st.detail}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Visit Us & Experience the Legacy */}
      <section className="py-16 bg-[#F8F9FA] border-b border-neutral-200">
        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55 }}
          className="max-w-3xl mx-auto px-4 text-center space-y-5"
        >
          <Award className="w-8 h-8 text-[#8B1E24] mx-auto" />
          <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E1E24]">
            Visit Us &amp; Experience the Legacy
          </h2>
          <p className="text-[15px] sm:text-base text-[#6C757D] leading-relaxed">
            Step into our flagship showroom in the heart of Jashore to feel the textures, explore
            the newest seasonal arrivals, and experience the hospitality that started over forty
            years ago.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onNavigateShop}
              className="px-7 py-3.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors"
            >
              Explore Our Collections
            </button>
            <button
              type="button"
              onClick={onNavigateBranches || onNavigateContact}
              className="px-7 py-3.5 border border-[#1E1E24] bg-white text-[#1E1E24] hover:bg-[#1E1E24] hover:text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors"
            >
              Visit Our Jashore Flagship Store
            </button>
          </div>
        </motion.div>
      </section>

      {/* 9. Customer Reviews Section */}
      <ReviewsSection
        reviews={reviews}
        products={products}
        onReviewSubmitted={onReviewSubmitted}
      />
    </main>
  );
}

const INQUIRY_TYPES = [
  'Fabric Availability',
  'Bridal & Bulk Orders',
  'Wholesale / Mill Partnership',
  'General Feedback',
];

const CONTACT_FAQS = [
  {
    q: 'Do you offer custom tailoring recommendations?',
    a: 'Yes. Our showroom staff can guide you on exact yardage requirements and connect you with trusted master tailors in Jashore.',
  },
  {
    q: 'Can I check fabric designs before visiting the store?',
    a: 'Yes. Message us on WhatsApp with what you are looking for, and our team will share real photos and pricing from our current floor stock.',
  },
  {
    q: 'Do you accept digital payments?',
    a: 'We accept cash, major debit/credit cards, and mobile financial services (bKash, Nagad, Rocket).',
  },
];

export function ContactPage({
  settings,
  initialSubject = '',
  products,
  reviews,
  onReviewSubmitted,
}: {
  settings: SiteSettings;
  initialSubject?: string;
  products: Product[];
  reviews: CustomerReview[];
  onReviewSubmitted: (review: CustomerReview) => void;
}) {
  const { user, profile, privateContact, logInquiryToFirestore } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [inquiryType, setInquiryType] = useState<string>(INQUIRY_TYPES[0]);
  const [message, setMessage] = useState(
    initialSubject ? `Inquiry regarding: ${initialSubject}\n` : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [whatsappDispatchUrl, setWhatsappDispatchUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      setName((prev) => prev || profile?.displayName || user.displayName || '');
      setEmail((prev) => prev || privateContact?.email || user.email || '');
      setPhone((prev) => prev || privateContact?.phone || '');
    }
  }, [user, profile, privateContact]);

  const whatsappDigits = (settings.whatsappPhone || '+8801753503305').replace(/\D+/g, '');
  const mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(
    settings.hqAddress || 'Haj Mohammed Mohosin Road, Jashore 7400, Bangladesh'
  )}`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    const computedSubject = initialSubject ? `${inquiryType} — ${initialSubject}` : inquiryType;
    try {
      let handledViaExpress = false;
      try {
        const res = await fetch('/api/inquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            email,
            phone,
            subject: computedSubject,
            message,
          }),
        });
        if (isJsonResponse(res)) {
          await res.json();
          handledViaExpress = true;
        } else if (res.status === 400) {
          const errData = await res.json().catch(() => ({}));
          setError(errData.error || 'Could not send message.');
          return;
        }
      } catch {
        // Express route absent on static host -> fall through cleanly
      }

      if (user) {
        await logInquiryToFirestore({
          subject: computedSubject,
          message: `From: ${name} (${phone || email})\n${message}`,
          preferredBranch: settings.hqAddress,
        });
      } else if (!handledViaExpress) {
        // Provide direct WhatsApp + showroom dispatch confirmation when static CDN has no Express API
        const whatsappText = encodeURIComponent(
          `Hello Modern Cloth Store Jashore,\nName: ${name}\nPhone: ${phone}\nSubject: ${computedSubject}\nMessage: ${message}`
        );
        setWhatsappDispatchUrl(`https://wa.me/${whatsappDigits}?text=${whatsappText}`);
      }

      setSubmitted(true);
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
    } catch {
      setError('Could not complete inquiry. Please contact us directly on WhatsApp or phone.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="bg-white overflow-x-hidden">
      {/* 1. Contact Hero */}
      <section className="bg-[#F8F9FA] border-b border-neutral-200 py-12 sm:py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-7"
          >
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B1E24] mb-3">
              Contact Us · Jashore Flagship Showroom
            </p>
            <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#1E1E24] leading-tight">
              We’d Love to Hear From You — Visit Us in Jashore or Reach Out Online.
            </h1>
            <p className="text-base sm:text-lg text-[#6C757D] mt-4 leading-relaxed max-w-2xl">
              Whether you are shopping for a wedding trousseau, inquiring about fabric availability,
              or planning a family visit to our flagship showroom, our team is ready to assist.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <div className="aspect-[16/10] bg-neutral-200 border border-neutral-200 overflow-hidden shadow-md">
              {settings.contactHeroImageUrl || settings.aboutHeroImageUrl || settings.saleImageUrl ? (
                <img
                  src={
                    settings.contactHeroImageUrl ||
                    settings.aboutHeroImageUrl ||
                    settings.saleImageUrl
                  }
                  alt="Modern Cloth Store Flagship Showroom in Jashore"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#2B2D36] to-[#17171C] flex items-center justify-center">
                  <span className="text-xs uppercase tracking-[0.2em] text-neutral-400">
                    Jashore Showroom · Est. 1983
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Showroom Address, Direct Channels & Send Us a Message */}
      <section className="py-14 sm:py-16 border-b border-neutral-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left Column: Flagship Address & Direct Contact Channels */}
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-5 space-y-6"
          >
            {/* Flagship Showroom Card */}
            <div className="bg-[#F8F9FA] border border-neutral-200 p-6 sm:p-7 space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8B1E24]">
                Visit Our Flagship Showroom
              </p>
              <div className="flex items-start gap-3 text-sm">
                <MapPin className="w-4 h-4 text-[#8B1E24] shrink-0 mt-1" />
                <div>
                  <span className="font-bold text-[#1E1E24] block">
                    Haj Mohammed Mohosin Road, Jashore 7400, Khulna Division, Bangladesh
                  </span>
                  <span className="text-xs text-[#6C757D] block mt-1">
                    H. M. M. Road, Jashore 7400, Bangladesh
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-3 text-sm">
                <Clock className="w-4 h-4 text-[#8B1E24] shrink-0 mt-1" />
                <div>
                  <span className="font-semibold text-[#1E1E24] block">Showroom Hours</span>
                  <span className="text-[#6C757D]">
                    {settings.showroomHours || 'Saturday – Thursday: 10:00 AM – 10:00 PM'}
                  </span>
                </div>
              </div>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Direct Contact Channels */}
            <div className="bg-[#F8F9FA] border border-neutral-200 p-6 sm:p-7 space-y-4 text-sm">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8B1E24]">
                Direct Contact Channels
              </p>

              <div className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-[#8B1E24] shrink-0 mt-1" />
                <div>
                  <span className="font-semibold text-[#1E1E24] block">
                    Customer Care &amp; Showroom Desk
                  </span>
                  <a
                    href={`tel:${(settings.supportPhone || '+8801711157698').replace(/\s+/g, '')}`}
                    className="text-[#6C757D] hover:text-[#8B1E24] font-mono tabular-nums"
                  >
                    {settings.supportPhone || '+880 1711157698'}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MessageCircle className="w-4 h-4 text-[#8B1E24] shrink-0 mt-1" />
                <div>
                  <span className="font-semibold text-[#1E1E24] block">
                    WhatsApp Inquiries &amp; Fabric Photos
                  </span>
                  <a
                    href={`https://wa.me/${whatsappDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#8B1E24] font-semibold font-mono tabular-nums hover:underline"
                  >
                    {settings.whatsappPhone || '+880 1753503305'}
                  </a>
                  <span className="block text-xs text-[#6C757D] mt-0.5">
                    Fastest response for stock checks and custom orders
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-[#8B1E24] shrink-0 mt-1" />
                <div>
                  <span className="font-semibold text-[#1E1E24] block">
                    General &amp; Business Inquiries
                  </span>
                  <a
                    href={`mailto:${settings.contactEmail}`}
                    className="text-[#6C757D] hover:text-[#8B1E24]"
                  >
                    {settings.contactEmail}
                  </a>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Send Us a Message Form */}
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="lg:col-span-7 bg-[#F8F9FA] border border-neutral-200 p-7 sm:p-9"
          >
            {submitted ? (
              <div className="py-12 text-center space-y-4">
                <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto" />
                <h2 className="font-serif text-2xl font-semibold text-[#1E1E24]">
                  Message Received
                </h2>
                <p className="text-sm text-[#6C757D] max-w-md mx-auto">
                  Thank you for writing to Modern Cloth Store. Our Jashore showroom desk will reply
                  via phone, WhatsApp, or email shortly.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {whatsappDispatchUrl && (
                    <a
                      href={whatsappDispatchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-6 py-2.5 bg-[#1E1E24] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Send Directly on WhatsApp</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setWhatsappDispatchUrl('');
                    }}
                    className="px-6 py-2.5 bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-wider"
                  >
                    Send Another Message
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8B1E24]">
                    Send Us a Message
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#1E1E24] mt-1">
                    Have a Question? Write to Us
                  </h2>
                </div>

                {error && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1.5">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full px-3.5 py-2.5 bg-white border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1.5">
                      Phone / WhatsApp Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+880 17XX-XXXXXX"
                      className="w-full px-3.5 py-2.5 bg-white border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1.5">
                      Email Address (Optional)
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 bg-white border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1.5">
                      Inquiry Type
                    </label>
                    <select
                      value={inquiryType}
                      onChange={(e) => setInquiryType(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                    >
                      {INQUIRY_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#1E1E24] mb-1.5">
                    Your Message *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share fabric preferences, event dates, or wholesale inquiries..."
                    className="w-full px-3.5 py-2.5 bg-white border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-8 py-3.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.15em] transition-colors disabled:opacity-60"
                >
                  {submitting ? 'Sending...' : 'Send Message'}
                </button>
              </form>
            )}
          </motion.div>
        </div>
      </section>

      {/* 3. Dedicated Inquiry Desks */}
      <section className="py-14 sm:py-16 bg-[#F8F9FA] border-b border-neutral-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="mb-8"
          >
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B1E24] mb-1.5">
              Dedicated Inquiry Desks
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#1E1E24]">
              Specialised Family &amp; Institutional Support
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <motion.div
              variants={fadeUp}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45 }}
              className="bg-white border border-neutral-200 p-7 space-y-3"
            >
              <div className="w-10 h-10 bg-[#8B1E24]/10 text-[#8B1E24] flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#1E1E24]">
                Bridal, Wedding &amp; Family Bulk Orders
              </h3>
              <p className="text-sm text-[#6C757D] leading-relaxed">
                Planning a wedding or festive family event? Speak directly with our senior fabric
                specialists to curate matching saree sets, panjabi fabrics, and custom suiting
                bundles at special package rates.
              </p>
            </motion.div>

            <motion.div
              variants={fadeUp}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: 0.08 }}
              className="bg-white border border-neutral-200 p-7 space-y-3"
            >
              <div className="w-10 h-10 bg-[#8B1E24]/10 text-[#8B1E24] flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#1E1E24]">
                Corporate, Institutional &amp; Wholesale Partnerships
              </h3>
              <p className="text-sm text-[#6C757D] leading-relaxed">
                For uniform fabrics, corporate gifting, or institutional textile supply across Jashore
                and Khulna Division, connect directly with our management office led by Director
                &amp; General Manager Joy Dutta.
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 4. Quick Answers Before You Visit */}
      <section className="py-14 sm:py-16 bg-white border-b border-neutral-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="mb-8"
          >
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B1E24] mb-1.5">
              Quick Answers Before You Visit
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#1E1E24]">
              Frequently Asked Questions
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {CONTACT_FAQS.map((faq, idx) => (
              <motion.div
                key={faq.q}
                variants={fadeUp}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                className="bg-[#F8F9FA] border border-neutral-200 p-6 space-y-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <HelpCircle className="w-4 h-4 text-[#8B1E24] shrink-0 mt-1" />
                  <h3 className="text-sm font-bold text-[#1E1E24] leading-snug">{faq.q}</h3>
                </div>
                <p className="text-xs sm:text-sm text-[#6C757D] leading-relaxed pl-6">{faq.a}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Customer Reviews & Submission directly accessible from Contact */}
      <ReviewsSection
        reviews={reviews}
        products={products}
        onReviewSubmitted={onReviewSubmitted}
      />
    </main>
  );
}

export function QuickViewModal({
  product,
  showcaseOnlyMode = false,
  onClose,
  onAddToCart,
  onInquireProduct,
  onOpenFullDetails,
}: {
  product: Product | null;
  showcaseOnlyMode?: boolean;
  onClose: () => void;
  onAddToCart: (product: Product, size: string) => void;
  onInquireProduct: (product: Product, size: string) => void;
  onOpenFullDetails: (product: Product) => void;
}) {
  const [size, setSize] = useState<string>('');
  if (!product) return null;

  const sizes = product.sizes.length > 0 ? product.sizes : ['M', 'L', 'XL'];
  const activeSize = size && sizes.includes(size) ? size : sizes[0];
  const effectivePrice = product.discountPrice ?? product.price;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/55" onClick={onClose} />
      <div className="relative z-10 bg-white border border-neutral-200 max-w-3xl w-full grid grid-cols-1 md:grid-cols-2 overflow-hidden shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute top-3 right-3 z-20 w-9 h-9 bg-white border border-neutral-200 flex items-center justify-center text-[#1E1E24] hover:text-[#8B1E24]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="aspect-[4/3] md:aspect-auto bg-[#F3F4F6]">
          <ProductVisual
            imageUrl={product.imageUrl}
            artworkKey={product.artworkKey}
            name={product.name}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8B1E24]">
              {product.category} · {product.sku}
            </p>
            <h2 className="font-serif text-2xl font-semibold text-[#1E1E24] mt-1">
              {product.name}
            </h2>
            <p className="text-xs text-[#6C757D] mt-1">{product.subtitle}</p>
            <div className="mt-4 flex items-baseline gap-2.5 tabular-nums">
              <span className="text-xl font-bold text-[#1E1E24]">{formatBDT(effectivePrice)}</span>
              {product.discountPrice && product.discountPrice < product.price && (
                <span className="text-sm text-[#6C757D] line-through">
                  {formatBDT(product.price)}
                </span>
              )}
            </div>
            <p className="text-sm text-[#6C757D] mt-4 leading-relaxed line-clamp-3">
              {product.description}
            </p>

            <div className="mt-5">
              <span className="block text-xs font-bold uppercase tracking-wider text-[#1E1E24] mb-2">
                Size / Format
              </span>
              <div className="flex flex-wrap gap-1.5">
                {sizes.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSize(sz)}
                    className={`px-3 py-1.5 text-xs font-semibold border ${
                      activeSize === sz
                        ? 'bg-[#1E1E24] text-white border-[#1E1E24]'
                        : 'bg-white text-[#1E1E24] border-neutral-300'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-neutral-100">
            {showcaseOnlyMode ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onInquireProduct(product, activeSize);
                }}
                className="w-full py-3 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors inline-flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Inquire About This Item</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => {
                  onAddToCart(product, activeSize);
                  onClose();
                }}
                className="w-full py-3 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors disabled:opacity-45"
              >
                {product.stock > 0 ? 'Add to Cart' : 'Out of Stock'}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullDetails(product);
              }}
              className="w-full py-2.5 border border-neutral-300 text-xs font-semibold uppercase tracking-wider text-[#1E1E24] hover:border-[#1E1E24]"
            >
              View Full Product Details &amp; Reviews
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ExchangePolicyModal({
  open,
  policyText,
  onClose,
}: {
  open: boolean;
  policyText: string;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/55" onClick={onClose} />
      <div className="relative z-10 bg-white border border-neutral-200 max-w-lg w-full p-7 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <h2 className="font-serif text-xl font-semibold text-[#1E1E24]">
            Showroom &amp; Exchange Policy
          </h2>
          <button type="button" onClick={onClose} aria-label="Close policy">
            <X className="w-5 h-5 text-[#1E1E24]" />
          </button>
        </div>
        <p className="text-sm text-[#6C757D] leading-relaxed">{policyText}</p>
        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-wider"
          >
            Understood
          </button>
        </div>
      </div>
    </div>
  );
}

export function OrderTrackModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [orderNumber, setOrderNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Partial<Order> | null>(null);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleTrack = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await fetch(
        `/api/orders/track?orderNumber=${encodeURIComponent(orderNumber)}&phone=${encodeURIComponent(phone)}`
      );
      if (!isJsonResponse(res)) {
        setError('Live order lookup requires our showroom desk — please message us on WhatsApp with your Order #.');
        return;
      }
      const data = await res.json();
      setResult(data);
    } catch {
      setError('Unable to check order status online right now. Please contact our Jashore desk on WhatsApp.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/55" onClick={onClose} />
      <div className="relative z-10 bg-white border border-neutral-200 max-w-lg w-full p-7 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <div className="flex items-center gap-2">
            <PackageSearch className="w-5 h-5 text-[#8B1E24]" />
            <h2 className="font-serif text-xl font-semibold text-[#1E1E24]">Track Your Order</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close order tracker">
            <X className="w-5 h-5 text-[#1E1E24]" />
          </button>
        </div>

        <form onSubmit={handleTrack} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="Order # (e.g. MCS-1001)"
              className="px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
            />
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone number"
              className="px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-wider"
          >
            {loading ? 'Checking...' : 'Check Status'}
          </button>
        </form>

        {error && <p className="text-xs text-[#8B1E24]">{error}</p>}

        {result && (
          <div className="bg-[#F8F9FA] border border-neutral-200 p-4 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-[#1E1E24]">{result.orderNumber}</span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#8B1E24]">
                {result.status}
              </span>
            </div>
            <p className="text-xs text-[#6C757D]">
              Placed {result.createdAt ? formatShortDate(result.createdAt) : ''} ·{' '}
              {result.paymentMethod} · Destination: {result.city}
            </p>
            <div className="pt-2 border-t border-neutral-200 flex justify-between font-semibold tabular-nums">
              <span>Total Amount</span>
              <span>{formatBDT(result.totalAmount || 0)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function WishlistDrawer({
  open,
  items,
  showcaseOnlyMode = false,
  onClose,
  onRemove,
  onAddToCart,
  onInquireProduct,
  onOpenProduct,
}: {
  open: boolean;
  items: Product[];
  showcaseOnlyMode?: boolean;
  onClose: () => void;
  onRemove: (id: number) => void;
  onAddToCart: (product: Product) => void;
  onInquireProduct: (product: Product) => void;
  onOpenProduct: (product: Product) => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
        <div className="px-6 py-5 border-b border-neutral-200 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-[#1E1E24]">
            Saved Fabrics &amp; Garments ({items.length})
          </h2>
          <button type="button" onClick={onClose} aria-label="Close saved items">
            <X className="w-5 h-5 text-[#1E1E24]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {items.length === 0 ? (
            <p className="text-sm text-[#6C757D] text-center py-12">
              Your saved list is empty. Bookmark cloths and garments to review in-store or inquire
              later.
            </p>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="flex gap-4 pb-4 border-b border-neutral-200 items-center"
              >
                <div className="w-20 h-16 bg-[#F3F4F6] shrink-0 overflow-hidden">
                  <ProductVisual
                    imageUrl={item.imageUrl}
                    artworkKey={item.artworkKey}
                    name={item.name}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProduct(item);
                    }}
                    className="text-sm font-semibold text-[#1E1E24] hover:text-[#8B1E24] text-left truncate block w-full"
                  >
                    {item.name}
                  </button>
                  <p className="text-xs font-bold text-[#1E1E24] tabular-nums mt-0.5">
                    {formatBDT(item.discountPrice ?? item.price)}
                  </p>
                  <div className="flex items-center gap-3 mt-2">
                    {showcaseOnlyMode ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onInquireProduct(item);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#8B1E24]"
                      >
                        <MessageSquare className="w-3 h-3" /> Inquire
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAddToCart(item)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#8B1E24]"
                      >
                        <ShoppingBag className="w-3 h-3" /> Add to Cart
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      className="text-[11px] text-[#6C757D] hover:text-[#1E1E24] inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
