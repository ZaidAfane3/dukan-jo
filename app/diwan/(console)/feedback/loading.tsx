import { FeedbackSkeleton, SkelBar, SkelPage } from "@/components/diwan/skeletons";
import { Bone } from "@/components/diwan/ui";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
const SkelBtnChip = ({ w }: { w: number }) => <Bone className="h-[31px]" style={{ width: w }} />;

export default function Loading() {
  /* the status chips at the start, the three kind chips (all, bugs, ideas) at the end */
  return (
    <SkelPage sub={false} bar={<SkelBar tabs={[97, 53, 58, 110, 153, 66, 66, 41]} filters={false} end={[113, 44, 50].map((x) => <SkelBtnChip key={x} w={x} />)} />}>
      <FeedbackSkeleton />
    </SkelPage>
  );
}
