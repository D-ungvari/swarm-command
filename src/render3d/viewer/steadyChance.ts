/** Drawing takes its chances from here, so that two pictures of the same moment are alike. To be imported before anything that keeps `Math.random`. */
let last = 1;
Math.random = () => { last = (last * 16807) % 2147483647; return last / 2147483647; };

export {};
