import { Env } from "../../server/env";
import { handleApi } from "../../server/router";

export const onRequest = ({ request, env }: { request: Request; env: Env }): Promise<Response> =>
  handleApi(request, env);
