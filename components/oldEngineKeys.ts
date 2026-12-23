/* Tests only: "seen-example-list", a list, and "seen-example", a key with a version, for the whole-copy save (serverSync.ts,
   app/api/store). Its tests use these where any list or key does, so they need no key of a page. Client and server share
   the two sets; after vi.resetModules() it is imported again. */
import { LIST_KEYS, VERSION_KEYS } from "./listMerge";

LIST_KEYS.add("seen-example-list");
VERSION_KEYS.add("seen-example");
