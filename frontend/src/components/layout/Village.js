import React from 'react';
import Parliament from './Parliament';

// The village road leads from the fields to Parliament.
export default function Village() {
  return <svg className="village" viewBox="0 0 720 450" aria-hidden="true">
    <defs>
      <g id="cottage">
        <path fill="#ffebbb" d="M0 0V-52L32-85L66-52V0Z"/>
        <path fill="#e4ad65" d="M66 0V-52H145V0Z"/>
        <path fill="#a84426" d="M-10-50L30-90H122L156-50H62L31-80L1-50Z"/>
        <path fill="#d96a32" d="M33-89H121L146-59H60Z"/>
        <path stroke="#a84426" strokeWidth="5" d="M0-4H145M60-52H154"/>
        <path fill="#493d25" d="M22 0V-40H44V0M85-36H99V-16H85ZM115-36H129V-16H115Z"/>
        <circle cx="32" cy="-58" r="5" fill="#ad522b"/>
      </g>
      <g id="grain" fill="currentColor">
        <path d="M0 0Q5-41-8-96" stroke="currentColor" fill="none" strokeWidth="2"/>
        <path d="M0-13Q-27-24-27-49Q-21-35 0-26Q7-46 20-54Q10-29 0-13"/>
        {[0,1,2,3,4].map(i=><path key={i} transform={`translate(${-1-i} ${-46-i*10}) rotate(-8)`} d="M0 0Q-11-3-10-16Q0-11 0 0Q1-12 9-17Q10-5 0 0"/>)}
      </g>
      <pattern id="crop" width="24" height="12" patternUnits="userSpaceOnUse">
        <path stroke="#ffdc6c" strokeWidth="2" fill="none" d="M2 4l5 4 4-6M17 12l4-4"/>
      </pattern>
      <g id="tyre">
        <circle r="31" fill="#292d21" stroke="#292d21" strokeWidth="5" strokeDasharray="6 3"/>
        <circle r="20" fill="#f6bc63"/><circle r="15" fill="#ac4221"/><circle r="6" fill="#582e20"/>
      </g>
    </defs>
    <path fill="#d0ba79" d="M28 274Q108 226 162 235Q218 181 277 226Q384 253 504 198Q627 148 699 276Z"/>
    <Parliament/>
    <path fill="#869448" d="M0 291Q210 212 333 258Q534 216 720 261V450H0Z"/>
    <g transform="translate(600 280)">
      <path fill="#533920" d="M-27 0Q0-27-18-91L-79-131L-70-139L-17-110L-26-166L-9-167L5-112L53-155L59-145L14-91Q3-26 26 0"/>
      <path fill="#324e2c" d="M-110-120Q-154-134-115-169Q-132-213-72-204Q-58-253-4-225Q35-253 63-202Q112-211 106-165Q138-127 84-117Q61-90 21-117Q-14-94-41-122Q-79-96-110-120"/>
      <path fill="#657b32" d="M-127-147Q-133-160-115-169Q-132-213-72-204Q-58-253-4-225Q35-253 63-202Q106-208 105-172Q80-180 58-161Q39-185 14-169Q-14-197-49-164Q-92-183-127-147"/>
      <path fill="#91a144" d="M-112-184Q-103-211-72-204Q-58-253-4-225Q35-253 63-202Q29-217 2-198Q-38-215-56-188Z"/>
      <path stroke="#584524" fill="none" d="M-82-137v65m13-55v31m120-32v67m6-62v52m18-52v26"/>
    </g>
    <use href="#cottage" transform="translate(165 268) scale(-.54 .54)"/>
    <use href="#cottage" transform="translate(410 269) scale(.57)"/>
    <use href="#cottage" transform="translate(492 288) scale(.91)"/>
    <path fill="#e4a52f" d="M0 296Q204 243 340 270Q486 308 720 266V450H0Z"/>
    <path fill="url(#crop)" d="M0 296Q204 243 340 270Q486 308 720 266V450H0Z"/>
    <path fill="#657b2a" d="M0 320Q224 275 340 294Q594 317 720 286V450H0Z"/>
    <path fill="#abb041" d="M0 359Q165 304 333 305Q606 344 720 302V402L0 417Z"/>
    <path fill="#394f23" d="M0 409Q210 337 720 341V450H0Z"/>
    <path fill="#f6ce88" d="M330 254C70 310 693 292 131 450H448C706 290 125 310 346 254Z"/>
    <path fill="#cc8945" d="M330 254C95 310 683 292 177 450H131C693 292 70 310 330 254Z"/>
    <g transform="translate(137 339) rotate(-5)">
      <path stroke="#343329" strokeWidth="5" d="M-16-33V-92M40-34V-92M95-41V-77"/>
      <path fill="#3c3423" d="M0-34V-56H23V-33L45-48L49-42L38-28H110V0H0Z"/>
      <path fill="#b53e21" d="M-33-90L-27-99H56L63-90ZM-36-26V-43H31L42-24V-47H112V-14H43L26-26Z"/>
      <path stroke="#ffb449" strokeWidth="5" d="M43-38H110M-36-42H30"/>
      <use href="#tyre"/><use href="#tyre" transform="translate(100 10) scale(.63)"/>
    </g>
    {Array.from({length:27},(_,i)=><use key={i} href="#grain" color={['#d89629','#f7cb5d','#829333','#203f26'][i%4]}
      transform={`translate(${i<9?i*21:465+(i-9)*16} ${468+i%3*15}) rotate(${i%5*13-26}) scale(${.8+Math.cos(i*2)*.38})`}/>)}
  </svg>;
}
