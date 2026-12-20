import React, { createContext } from 'react';
export const ThemeContext = createContext({ colorScheme: 'light' });
export function ThemeProvider({children}:{children:React.ReactNode}){ return <ThemeContext.Provider value={{colorScheme:'light'}}>{children}</ThemeContext.Provider>; }
