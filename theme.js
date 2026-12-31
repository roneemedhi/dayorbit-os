/* Set theme before first paint: saved choice wins, else OS preference. No FOUC. */
try{var t=localStorage.getItem('dayorbit-theme');if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';document.documentElement.dataset.theme=t;}catch(e){}
