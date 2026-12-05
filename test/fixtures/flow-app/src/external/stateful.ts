// 外部のフックの戻り値：配列の分割代入の要素（setX・穴あき・入れ子）と、関数を返すフック（navigate）。
import { useState } from "react";
import { useNavigate } from "react-router";
import { useNested } from "ext-lib";

export function useCounter(): void {
  const [count, setCount] = useState(0);
  setCount(count + 1);
}

export function useReset(): void {
  const [, setOnly] = useState("");
  setOnly("");
}

export function useInner(): void {
  const [[inner]] = useNested();
  inner();
}

export function useGo(): void {
  const navigate = useNavigate();
  navigate("/orders");
}
