import React from 'react';
import { motion } from 'framer-motion';

export const Card = ({
  children,
  className = '',
  glass = false,
  hover = true,
  onClick,
  ...props
}) => {
  return (
    <motion.div
      whileHover={hover ? { y: -4, transition: { duration: 0.2 } } : {}}
      onClick={onClick}
      className={`rounded-[20px] sm:rounded-[24px] bg-white border border-[#DADADA]/80 p-4 sm:p-6 shadow-soft-sm transition-all duration-300 min-w-0 ${
        glass ? 'glass-card' : ''
      } ${hover ? 'hover:shadow-soft-md hover:border-gold-300/80' : ''} ${className}`}
      {...props}
    >
      {children}
    </motion.div>
  );
};
