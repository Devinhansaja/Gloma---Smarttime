/** Inline, render-blocking check that decides whether the intro preloader is shown. */
export const preloadScript = `try{if(!sessionStorage.getItem('gloma-intro')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.dataset.preload='1'}}catch(e){}`;
