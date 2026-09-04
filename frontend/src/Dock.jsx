import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';

function DockItem({ icon, label, onClick, active, mouseX, baseItemSize, magnification }) {
    const ref = useRef(null);

    const distance = useTransform(mouseX, (val) => {
        const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
        return val - bounds.x - bounds.width / 2;
    });

    const widthTransform = useTransform(
        distance,
        [-magnification * 2, 0, magnification * 2],
        [baseItemSize, magnification, baseItemSize]
    );

    const width = useSpring(widthTransform, { mass: 0.1, stiffness: 150, damping: 12 });

    const [hovered, setHovered] = useState(false);

    return (
        <div className="relative flex flex-col items-center" style={{ width: baseItemSize }}>
            {/* Tooltip */}
            {hovered && (
                <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="absolute -top-9 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white whitespace-nowrap pointer-events-none z-50"
                    style={{
                        background: 'var(--ink)',
                        boxShadow: '0 4px 14px rgba(43,29,22,0.22)',
                    }}
                >
                    {label}
                </motion.div>
            )}
            <motion.button
                ref={ref}
                onClick={onClick}
                onMouseEnter={() => setHovered(true)}
                onMouseLeave={() => setHovered(false)}
                aria-label={label}
                style={{
                    width,
                    height: width,
                    background: active
                        ? 'linear-gradient(135deg, #C0472F, #E08A3C)'
                        : 'var(--surface)',
                    border: `1px solid ${active ? 'transparent' : 'var(--line)'}`,
                    boxShadow: active
                        ? '0 4px 14px rgba(192,71,47,0.30)'
                        : '0 1px 3px rgba(43,29,22,0.06)',
                    borderRadius: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                }}
                whileTap={{ scale: 0.9 }}
            >
                <span style={{ color: active ? '#fff' : 'var(--ink-soft)' }}>{icon}</span>
            </motion.button>
        </div>
    );
}

export default function Dock({
    items = [],
    panelHeight = 56,
    baseItemSize = 40,
    magnification = 56,
    className = '',
}) {
    const mouseX = useMotionValue(Infinity);

    return (
        <motion.div
            onMouseMove={(e) => mouseX.set(e.clientX)}
            onMouseLeave={() => mouseX.set(Infinity)}
            className={`flex items-end gap-2.5 px-3 ${className}`}
            style={{
                height: panelHeight,
                background: 'var(--sand)',
                border: '1px solid var(--line)',
                borderRadius: 20,
                boxShadow: 'inset 0 1px 2px rgba(43,29,22,0.04)',
                paddingBottom: 8,
            }}
        >
            {items.map((item, i) => (
                <DockItem
                    key={i}
                    icon={item.icon}
                    label={item.label}
                    active={item.active}
                    onClick={item.onClick}
                    mouseX={mouseX}
                    baseItemSize={baseItemSize}
                    magnification={magnification}
                />
            ))}
        </motion.div>
    );
}
