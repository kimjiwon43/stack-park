export {};
type Props=Record<string,string|number|boolean>;
export interface Metrics{
  log(event:'tutorial'|'shop_view'|'shop_tap'|'shop_buy'|'ad'|(string&{}),props?:Props):void;
  start(level:string|number,props?:Props):void;
  end(result:'win'|'lose'|'quit',props?:Props):void;
  choose(yes:boolean):void;
  flush():Promise<void>;
  answer(id:number,status:number):void;
  readonly ready:boolean;
  readonly on:boolean;
}
declare global{
  function createMetrics(config:{game:string;key?:string;version?:string;edition?:string;url?:string;lang?:()=>string;muted?:()=>boolean;native?:{send(id:number,body:string):void};test?:boolean}):Metrics;
}
