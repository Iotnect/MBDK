import { useEffect, useId, useRef, useState } from 'react';

// Simplified from the local OpenStreetMap snapshot, following Federal Route 2 through central Klang.
const federalRoute = 'M-32 618L75 556 124 529 170 504 208 483Q225 467 220 444L210 417Q204 405 202 379L198 343Q198 310 222 286L283 255Q299 237 319 210L360 150Q380 125 407 127L511 129 559 105 630 68 718 19 835 -42';
const klangRiver = 'M-68 -38C48 -104 94 -82 99 1S104 53 110 66Q132 106 189 141T321 222Q354 249 371 240T445 227Q475 225 486 237T528 336Q554 379 600 405L680 431';
const connectingRoads = [
    'M204 78Q218 57 233 40L270 32 288 22',
    'M204 78Q214 93 250 118L286 147 323 178',
    'M380 115Q393 103 400 75L410 32 428 -38',
    'M328 341Q341 316 343 298L371 207Q375 195 381 192L460 156',
];

export function KlangMapPreview() {
    const riverId = useId();
    const preview = useRef<SVGSVGElement>(null);
    const [inView, setInView] = useState(false);

    useEffect(() => {
        if (!preview.current) { return; }

        const visibleThreshold = 0.4;
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.intersectionRatio >= visibleThreshold) {
                setInView(true);
                observer.disconnect();
            }
        }, { threshold: visibleThreshold });
        observer.observe(preview.current);
        return () => observer.disconnect();
    }, []);

    return (
        <svg aria-label="Pratonton laluan utama Klang melalui Jambatan Kota dan Lebuhraya Persekutuan" className="block size-full" data-animate={inView ? '' : undefined} ref={preview} role="img" preserveAspectRatio="xMidYMid slice" viewBox="0 0 640 480">
            <defs>
                <linearGradient id={riverId} x2="100%" y2="100%">
                    <stop stopColor="#2a9aa0" />
                    <stop offset="1" stopColor="#11656d" />
                </linearGradient>
            </defs>
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d={klangRiver} stroke="#7fd6d3" strokeOpacity=".3" strokeWidth="46" />
                <path d={klangRiver} stroke={`url(#${riverId})`} strokeWidth="42" />
                {connectingRoads.map((road) => <path d={road} key={road} stroke="#e0a9a3" strokeOpacity=".43" strokeWidth="2.5" />)}
                <path d={federalRoute} stroke="#ffc368" strokeOpacity=".16" strokeWidth="20" />
                <path d={federalRoute} stroke="#170d14" strokeWidth="12" />
                <path d={federalRoute} stroke="#ffc368" strokeWidth="8" />
                <path className="klang-preview-route-glow" d={federalRoute} pathLength="1" stroke="#fff4c6" strokeWidth="8" />
            </g>
            <g fill="none" stroke="#ddad97" strokeOpacity=".75" strokeWidth="1.5">
                <path d="M312 219H288L273 203H145M503 129V97H454M198 343H247" />
            </g>
            <g fill="#ffe4a8" stroke="#39202b" strokeWidth="2.5">
                <circle cx="312" cy="219" r="6" />
                <circle cx="503" cy="129" r="6" />
                <circle cx="198" cy="343" r="6" />
            </g>
            <g fill="#fff6e6" fontSize="21" fontWeight="650" paintOrder="stroke" stroke="#3d0812" strokeLinejoin="round" strokeWidth="5">
                <text x="145" y="193">Jambatan Kota</text>
                <text x="268" y="85">Lebuhraya Persekutuan</text>
                <text x="259" y="350">Pusat Bandar Klang</text>
            </g>
            <text x="366" y="284" fill="#a9e6e2" fontSize="20" fontStyle="italic">Sungai Klang</text>
        </svg>
    );
}
