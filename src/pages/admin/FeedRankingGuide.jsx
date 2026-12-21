import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

// "How ranking works": a read-only explainer of the feed ranking algorithm (design: the "BOOM ranking architecture"
// doc), in simple Hinglish, so an admin can check the flow any time. The numbers are the server defaults in
// constant/feedRanking.js (RANKING_DEFAULTS); keep them in step when those change. Only the switch is live data.

const KIND_DATA = {
  boom: {
    word: 'BOOM',
    halfLife: '72 ghante (3 din)',
    signals: [
      ['Asli booking: BOOM dekhne / like / save ke 7 din ke andar us vendor ki booking (sirf bonus)', '25%'],
      ['Kitna video dekha', '15%'],
      ['Book / chat / call / WhatsApp / link tap', '15%'],
      ['Share', '12%'],
      ['Pura video dekha', '10%'],
      ['Save', '8%'],
      ['Profile kholi', '6%'],
      ['Dobara chalaya (loop)', '3%'],
      ['Comment', '3%'],
      ['Like', '3%'],
    ],
    stages: ['300', '1,500', '7,500'],
    pools: [
      ['Shehar (city)', '35%', 'Aapke shehar ke achhe BOOMs'],
      ['Pasand (taste)', '25%', 'Aapki top 3 categories ke BOOMs'],
      ['Follows', '15%', 'Jinhe aap follow karte ho, pichhle 14 din ke'],
      ['Fresh', '15%', 'Naye BOOMs jinka test chal raha hai (72 ghante tak)'],
      ['Explore', '10%', 'Nayi categories, taaki feed ek jaisi na ho'],
      ['Global', 'baaki', 'Jagah bachi to poore platform ke top BOOMs'],
    ],
    personal: 'Shehar match (same city 100%, same state 70%, bahar 40%) × follow karte ho to 1.3 guna × aapki pasand ki category aur creator ka boost.',
    rerank: [
      'Ek hi creator ke do BOOM kabhi lagataar nahi aate.',
      'Ek session (100 items) me ek creator ke 3 se zyada BOOM nahi.',
      'Har 5ve item par ek fresh BOOM, har 10ve par ek explore BOOM.',
    ],
  },
  post: {
    word: 'post',
    halfLife: '36 ghante (1.5 din)',
    signals: [
      ['Kitna dekha (video) / 3 second+ ruke (photo)', '25%'],
      ['Share', '15%'],
      ['Tagged vendor ya profile par tap', '15%'],
      ['Comment', '12%'],
      ['Pura video dekha / photo kholi', '10%'],
      ['Save', '10%'],
      ['Like', '8%'],
      ['Dobara chalaya (loop)', '5%'],
    ],
    stages: ['100', '500', '2,500'],
    pools: [
      ['Connections', '45%', 'Vibe connections aur followed accounts ke pichhle 7 din ke posts (sabse upar)'],
      ['Shehar (city)', '20%', 'Aapke shehar ke public posts'],
      ['Pasand (taste)', '15%', 'Aapki pasand ki categories ke posts'],
      ['Fresh', '10%', 'Naye posts jinka test chal raha hai (36 ghante tak)'],
      ['Explore', '10%', 'Nayi categories'],
      ['Global', 'baaki', 'Jagah bachi to poore platform ke top public posts'],
    ],
    personal: 'Shehar aur pasand ka match, aur connection ke posts par "kitne kareeb ho" (aap us insaan ke posts se kitna judte ho) ka 1.5 guna tak boost.',
    rerank: [
      'Ek hi insaan ke do post kabhi lagataar nahi aate.',
      'Kisi bhi 10 posts me ek insaan ke 2 se zyada nahi.',
      'Har 10ve item par ek fresh post aur ek explore post.',
    ],
  },
}

const MODE_TEXT = {
  off: 'Off: sabko purani newest-first feed',
  optin: 'Team test: sirf ?ranked=1 wali request ko ranked feed',
  on: 'On: sabhi users ko ranked feed',
}
const modeTextOf = (c) => (!c ? 'Pata nahi (status load nahi hua)' : c.mode === 'percent' ? `A/B test: ${c.rankedPercent}% users ko ranked feed, baaki ko purani` : MODE_TEXT[c.mode] || c.mode)

function Step({ n, title, children }) {
  return (
    <section className="relative pl-10">
      <span className="absolute left-0 top-0 w-7 h-7 rounded-full bg-brand text-white text-xs font-black flex items-center justify-center">{n}</span>
      <h3 className="text-sm font-black text-slate-800 pt-1">{title}</h3>
      <div className="mt-1.5 text-[13px] text-slate-600 leading-relaxed space-y-1.5">{children}</div>
    </section>
  )
}

function Table({ head, rows }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-100">
      <table className="w-full text-xs">
        <thead className="bg-slate-50 text-slate-500">
          <tr>{head.map((h) => <th key={h} className="text-left font-bold px-3 py-2">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-t border-slate-100">
              {r.map((c, i) => <td key={i} className={`px-3 py-1.5 ${i === 1 ? 'font-bold text-slate-800 whitespace-nowrap' : ''}`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Mounted only while open, so it starts on the tab the page is showing.
export default function FeedRankingGuide({ onClose, initialKind = 'boom', status }) {
  const [kind, setKind] = useState(initialKind)
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow }
  }, [onClose])

  const d = KIND_DATA[kind]
  const isPost = kind === 'post'
  const live = status ? (isPost ? status.post : status) : null

  return createPortal(
    <div className="fixed inset-0 z-[9998] flex justify-end" role="dialog" aria-modal="true" aria-label="Ranking kaise kaam karti hai">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative w-full max-w-2xl h-full bg-white shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-slate-800">Feed ranking kaise kaam karti hai</h2>
            <p className="text-xs text-slate-500 mt-0.5">Shuru se aakhir tak poora flow, simple bhasha me</p>
            <div className="flex gap-1.5 mt-3">
              {['boom', 'post'].map((k) => (
                <button key={k} onClick={() => setKind(k)} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${kind === k ? 'bg-brand text-white' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}>
                  {k === 'post' ? 'Vibe posts' : 'BOOMs'}
                </button>
              ))}
            </div>
          </div>
          <button onClick={onClose} aria-label="Band karo" className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 text-lg leading-none">×</button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          <div className="rounded-xl bg-brand/5 border border-brand/15 p-4 text-[13px] text-slate-700 leading-relaxed">
            <p className="font-bold text-slate-800">Ek line me</p>
            <p className="mt-1">
              Purani feed sirf "sabse naya pehle" dikhati thi. Ranked feed har {d.word} ko ek <b>score</b> deti hai (log use kitna pasand kar rahe hain × woh kitna naya hai), phir har user ke liye
              uske shehar, follows aur pasand ke hisaab se apni list banati hai.
            </p>
            <p className="mt-2 text-xs text-slate-500">Abhi ka switch: <b className="text-slate-700">{modeTextOf(live)}</b></p>
          </div>

          <div className="rounded-xl border border-slate-100 p-3 text-xs text-slate-600 font-semibold flex flex-wrap items-center gap-1.5">
            {['App events', 'Worker score', 'Test waves', 'User ki pasand', 'Feed banana', 'Final order', 'App ko list'].map((s, i, a) => (
              <span key={s} className="flex items-center gap-1.5">
                <span className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200">{s}</span>
                {i < a.length - 1 && <span className="text-slate-300">→</span>}
              </span>
            ))}
          </div>

          <Step n="1" title="App batati hai user ne kya dekha">
            <p>Jab koi {d.word} screen par aata hai, app server ko chhota sa event bhejti hai: kitni der dekha, pura dekha ya nahi, profile / vendor / link par tap kiya ya nahi.</p>
            <p>Likes, saves, shares, comments, reports aur "Not interested" pehle se database me hote hain.</p>
            <p className="text-xs text-slate-500">Dhyan: jab tak app ye events nahi bhejti, score zyaada tar likes / saves aur naye-pan par hi bante hain.</p>
          </Step>

          <Step n="2" title="Worker har 5 minute me score banata hai">
            <p>Server ke saath ek alag program (worker, <code>jashanz-ranker</code>) chalta hai. Yeh app ki request ke beech kuch nahi karta, sirf background me score likhta hai.</p>
            <Table head={['Kaam', 'Kab']} rows={[
              ['Naye / abhi dekhe gaye ' + d.word + ' ka score', 'Har 5 min'],
              ['User ki pasand (taste) dobara banana', 'Har 30 min'],
              ['Platform ka average, naye-pan ka update', 'Har 1 ghanta'],
              ['Sabka score shuru se dobara', 'Har 3 ghante'],
              ['Feed Health ke daily numbers', 'Har 6 ghante'],
            ]} />
          </Step>

          <Step n="3" title="Quality: log ise kitna pasand kar rahe hain">
            <p>Har action ko platform ke average se compare kiya jata hai. Average se 2 guna share mile to share ka "lift" 2 hai. Phir in weights se jod kar <b>quality</b> banti hai:</p>
            <Table head={['Action', 'Weight']} rows={d.signals} />
            {!isPost && (
              <p><b>Booking sabse bada signal hai:</b> booking kis BOOM se aayi yeh save nahi hota, isliye user ne vendor ka jo bhi BOOM booking se 7 din pehle tak dekha (ya like / save / share kiya) use credit milta hai, ek user ka ek baar. Cancel aur bina payment wali booking nahi ginti. Booking na ho to score nahi ghatta (zyaadatar log booking nahi karte), booking ho to BOOM upar jaata hai.</p>
            )}
            <ul className="list-disc pl-4 space-y-1">
              <li><b>Kam data par bharosa kam:</b> har {d.word} ke saath 30 "average" viewers jode jaate hain. 2 viewers me 2 likes se koi top par nahi jaata.</li>
              <li><b>Ek cheez sab kuch nahi:</b> kisi bhi action ka lift 4 se zyada nahi gina jaata.</li>
              <li><b>Minus points:</b> jaldi skip, "Not interested" aur report score ghatate hain (report sabse zyada), par score 20% se neeche nahi jaata.</li>
              <li><b>Fake accounts se bachav:</b> sirf woh viewers gine jaate hain jinka account kam se kam 24 ghante purana hai.</li>
            </ul>
          </Step>

          <Step n="4" title="Freshness: naya kitna hai">
            <p><b>Final score = quality × freshness.</b> Freshness har {d.halfLife} me aadhi ho jaati hai. Isse purana content dheere dheere neeche jaata hai, chahe kitna bhi achha ho.</p>
            <p className="text-xs text-slate-500">Example: quality 1.2 wala {d.word} abhi 1.2 score rakhta hai, {d.halfLife.split(' (')[0]} baad 0.6.</p>
          </Step>

          <Step n="5" title="Naye content ka test (test waves)">
            <p>Har naya {d.word} pehle thode logon ko dikhaya jaata hai. Achha chala to agle bade group me jaata hai, nahi to wahin ruk jaata hai (kabhi neeche nahi girta).</p>
            <Table head={['Stage', 'Viewers tak', 'Aage jaane ke liye quality']} rows={[
              ['Stage 1', d.stages[0], '0.9+'],
              ['Stage 2', d.stages[1], '1.0+'],
              ['Stage 3', d.stages[2], '1.1+'],
            ]} />
            <p>Test me chal rahe items "Fresh" pool me aate hain; kise mauka mile yeh thoda luck aur thoda ab tak ke result se tay hota hai (Thompson draw), taaki naye creators ko bhi chance mile.</p>
            {isPost && <p>Jinka account 24 ghante se naya hai, ya jo ek din me 10 se zyada post kar chuke hain, unke posts test wave me nahi jaate.</p>}
          </Step>

          <Step n="6" title="Shaky traffic par rok (Held back)">
            <p>Agar kisi {d.word} ke 100+ viewers ho jaayein aur unme aadhe se zyada accounts 3 din se naye hon, to woh <b>flag</b> ho jaata hai: feed me nahi dikhta aur aage promote nahi hota.</p>
            <p>Admin Feed Health ke "Held back" section me dekh kar "Clear flag" kar sakta hai, agar traffic asli lage.</p>
          </Step>

          <Step n="7" title="User ki pasand (taste)">
            <p>Har 30 minute me har active user ki pasand banti hai: kaunsi categories aur kaunse creators ke saath woh judta hai. Sabse zyada points <b>asli booking</b> ko (6), phir booking tap (3), share / save (2), pura dekhna, like, follow. Purani pasand roz thodi kam hoti jaati hai (3% roz).</p>
            <p>BOOMs aur posts dono ki pasand ek hi jagah judti hai. Kisi creator par 2 baar "Not interested" = woh creator us user ko nahi dikhega.</p>
          </Step>

          <Step n="8" title="User ke liye feed banana">
            <p>Jab user feed kholta hai, server alag alag "pools" se items uthata hai:</p>
            <Table head={['Pool', 'Hissa', 'Kya aata hai']} rows={d.pools} />
            <p><b>Hata diye jaate hain:</b> jo user 14 din me dekh chuka hai, jin par "Not interested" kiya, apne khud ke, blocked accounts ke, aur private content jo user ko dikhna nahi chahiye.</p>
            <p><b>Personal score</b> = final score × {d.personal}</p>
          </Step>

          <Step n="9" title="Final order (rerank)">
            <ul className="list-disc pl-4 space-y-1">
              {d.rerank.map((r) => <li key={r}>{r}</li>)}
            </ul>
            <p>100 items ki list ek session me 30 minute ke liye save hoti hai. User scroll kare to agla page usi list se aata hai (<code>nextCursor</code>), taaki kuch repeat ya miss na ho. List khatam ho to nayi list banti hai.</p>
          </Step>

          {isPost && (
            <Step n="10" title="Privacy (sirf vibe posts)">
              <ul className="list-disc pl-4 space-y-1">
                <li>Connections pool wahi privacy rule use karta hai jo purani feed karti thi.</li>
                <li>Baaki pools me sirf woh posts jaate hain jo <b>public</b> hain, jinka author private profile wala user nahi hai, aur jiska account active hai.</li>
                <li>Bhejne se pehle har page dobara privacy rule se check hota hai, isliye private post kabhi galat insaan tak nahi pahunchta.</li>
              </ul>
            </Step>
          )}

          <Step n={isPost ? '11' : '10'} title="Switch aur safety">
            <Table head={['Option', 'Kya hota hai']} rows={[
              ['Off', 'Sabko purani newest-first feed. Score phir bhi bante rehte hain.'],
              ['Team test', 'Sirf ?ranked=1 wali request (team / testing) ko ranked feed.'],
              ['A/B test', 'Chune hue % users ko ranked feed, baaki ko purani. Feed Health dono ki tulna dikhata hai.'],
              ['On', 'Sabhi users ko ranked feed. Tulna ke liye koi group nahi bachta.'],
            ]} />
            <p>Ranked feed me koi bhi error aaye, ya rank karne ko kuch na ho, to user ko apne aap purani feed mil jaati hai: feed kabhi khaali ya band nahi hoti.</p>
            <p>Ranked feed ke har item me <code>rank {'{ reqId, pos, src }'}</code> aata hai. <code>src</code> batata hai item kis pool se aaya.</p>
          </Step>

          <Step n={isPost ? '12' : '11'} title="Feed Health page kaise padhein">
            <ul className="list-disc pl-4 space-y-1">
              <li><b>Ranked vs Newest-first:</b> A/B test me dono group ke numbers (dekhne ka time, actions, wapas aana) aamne saamne. Ranked wala lagataar behtar ho tabhi "On" karein.</li>
              <li><b>Top {d.word}s:</b> abhi sabse upar kya hai aur kyun (quality, freshness, stage).</li>
              <li><b>Held back:</b> flag hue items.</li>
              <li><b>Worker:</b> har job last kab chali. Koi job ghanton se na chale to worker check karwayein.</li>
            </ul>
            <p className="text-xs text-slate-500">Data jitna zyada (app events + kuch din), ranking utni behtar. Shuru me order newest-first jaisa hi lag sakta hai.</p>
          </Step>
        </div>
      </div>
    </div>,
    document.body,
  )
}
