// The only file that calls the network. Grafana, config.json and catalog.json all go through here,
// so timeouts, headers and the demo's recorded answers have one place to live.
export function request(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, init);
}
