import { FoodsManager } from "@/components/food/FoodsManager";
import { FOOD_TABS } from "@/components/food/tabs";
import { Tabs } from "@/components/ui";
import { db } from "@/lib/db";

export const metadata = { title: "My foods" };

export default async function FoodsPage() {
  const foods = await db.food.findMany({ orderBy: { name: "asc" } });
  return (
    <>
      <Tabs tabs={FOOD_TABS} current="/food/foods" />
      <FoodsManager foods={foods} />
    </>
  );
}
