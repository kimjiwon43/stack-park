export {};
type Props=Record<string,string|number|boolean>;
export interface Metrics{
  log(event:'tutorial'|'shop_view'|'shop_tap'|'shop_buy'|'ad'|(string&{}),props?:Props):void;
  start(level:string|number,props?:Props):void;
  end(result:'win'|'lose'|'quit',props?:Props):void;
  choose(yes:boolean):void;
  readonly fresh:boolean;
  readonly ready:boolean;
  readonly on:boolean;
}
declare global{
  function createMetrics(config:{game:string;key?:string;version?:string;edition?:string;open?:boolean;lang?:()=>string;muted?:()=>boolean;native?:{log(event:string,props:string):void;allow(yes:boolean):void};test?:boolean}):Metrics;
}
