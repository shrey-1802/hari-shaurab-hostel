import React from 'react';

export const Card = ({
  children,
  className = '',
  glass = false,
  hover = true,
  onClick,
  ...props
}) => {
  return (
    <div
      onClick={onClick}
      className={`rounded-[20px] sm:rounded-[24px] bg-white border border-[#DADADA]/80 p-4 sm:p-6 shadow-soft-sm min-w-0 ${
        glass ? 'glass-card' : ''
      } ${
        hover
          ? 'transition-[transform,box-shadow,border-color] duration-200 lg:hover:-translate-y-1 lg:hover:shadow-soft-md lg:hover:border-gold-300/80'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
