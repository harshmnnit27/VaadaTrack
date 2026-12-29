import React from 'react';

// The columns follow the curve of the old Parliament House in New Delhi.
export default function Parliament() {
  return (
    <svg x="100" y="5" width="440" height="254" viewBox="0 0 660 380" aria-hidden="true">
      <defs>
        <linearGradient id="sandstone">
          <stop stopColor="#af6644"/><stop offset=".38" stopColor="#ecad72"/><stop offset="1" stopColor="#a95a3c"/>
        </linearGradient>
        <pattern id="stone" width="12" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 0H12M0 4H12M3 0V4M9 4V8" stroke="#763f30" strokeWidth=".6" opacity=".5"/>
        </pattern>
        <g id="tree">
          <path d="M-5 0L-3-49L-28-74L0-56L22-81L4-47L6 0Z"/>
          <path d="M-26-48Q-61-43-51-70Q-60-84-40-92Q-44-112-18-110Q-6-134 16-114Q42-118 41-96Q68-83 51-69Q54-43 21-47Q4-35-26-48"/>
        </g>
      </defs>
      <circle cx="382" cy="200" r="172" fill="#ffbb60"/>
      {[0,1,2,3,4,5].map(i => <path key={i} d={`M150 ${108+i*18}h450`} stroke="#fff1cd" opacity=".55" strokeWidth={1+i}/>)}
      <g stroke="#254946" fill="none" strokeWidth="2" strokeLinecap="round">
        {[[128,126],[170,101],[198,121],[545,69],[571,85]].map(([x,y]) =>
          <path key={x} transform={`translate(${x} ${y})`} d="M0 0q8 0 11 6q3-8 12-9"/>)}
      </g>
      <g fill="#94a46a">
        {[84,146,565,615].map(x => <use key={x} href="#tree" transform={`translate(${x} 331) scale(.85)`}/>)}
      </g>
      <path d="M91 247Q346 107 614 247V356H91Z" fill="#503c32"/>
      <path d="M85 240Q346 95 620 240v13Q346 108 85 253Z" fill="#b36943"/>
      <path d="M81 240Q346 92 624 240M87 250Q346 106 618 250" stroke="#ffe0a6" strokeWidth="4" fill="none"/>
      {Array.from({length:39},(_,i) => {
        const t = (i-19)/19;
        const x = 352 + 257*Math.sin(t*1.36);
        const y = 182 + 70*((x-352)/266)**2;
        return <g key={i} transform={`translate(${x} ${y}) scale(${1-.65*t*t} ${(298-y)/116})`}>
          <path fill="#ffe0aa" d="M-8 0H8V6H5V109H8V116H-8V109H-5V6H-8Z"/>
          <path fill="#be8051" d="M1 6H5V109H1Z"/>
          <path stroke="#ac704a" d="M-8 4H8M-6 10H6M-6 106H6"/>
        </g>;
      })}
      <path d="M88 298Q352 276 617 298V355H88Z" fill="url(#sandstone)" stroke="#ffdc98" strokeWidth="5"/>
      <path d="M88 300Q352 278 617 300V355H88Z" fill="url(#stone)"/>
      {Array.from({length:23},(_,i) => <rect key={i} x={105+i*22} y={305+((i-11)/4)**2} width="9" height="24" fill="#533b31"/>)}
      <path d="M352 167V66" stroke="#35483d" strokeWidth="3"/>
      <path d="M354 68c23-10 44 12 70 0v39c-26 12-47-10-70 0" fill="#fffaf0"/>
      <path d="M354 68c23-10 44 12 70 0v13c-26 12-47-10-70 0" fill="#ed7d23"/>
      <path d="M354 94c23-10 44 12 70 0v13c-26 12-47-10-70 0" fill="#138458"/>
      <circle cx="389" cy="88" r="5" stroke="#213963" fill="none" strokeWidth="2"/>
      <path fill="#ae623d" d="M286 350V267H416V350Z"/>
      <path fill="#433329" d="M296 350V282H406V350Z"/>
      {[294,313,332,370,389,408].map(x => <rect key={x} x={x} y="277" width="8" height="68" fill="#ffd698"/>)}
      <path d="M277 270H425M268 345H434M256 352H446" stroke="#ffe2ac" strokeWidth="7"/>
      <g fill="#617047">
        {[64,119,564,620].map((x,i) => <use key={x} href="#tree" transform={`translate(${x} 363) scale(${i%2 ? .67 : .88})`}/>)}
      </g>
      <path d="M0 380Q25 320 84 339Q120 305 165 333Q215 322 256 354H450Q505 305 544 334Q592 300 660 340V380Z" fill="#465935"/>
      <path d="M265 356H435L508 380H190Z" fill="#e1ad73"/>
    </svg>
  );
}
