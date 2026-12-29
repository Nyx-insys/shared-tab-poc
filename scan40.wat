;; B4.0 software display. Compile with WABT wat2wasm --enable-multi-memory.
;; Memory 0 is the unmodified ST-JIT image. All stores go to private memory 1.
;; There are two equally sized planes in private memory: masked XRGB and RGBA.
(module
 (import "env" "heap" (memory $src 0))
 (memory $cache (export "cache") 1)
 (func (export "scan") (param $base i32) (param $w i32) (param $h i32)
        (result i32 i32 i32 i32)
  (local $bytes i32) (local $pitch i32) (local $p i32) (local $offset i32)
  (local $row i32) (local $end i32) (local $y i32) (local $until i32)
  (local $x i32) (local $x0 i32) (local $y0 i32) (local $x1 i32) (local $y1 i32)
  (local $v v128) (local $rgb v128) (local $diff v128) (local $bits i32)
  (local.set $pitch (i32.shl (local.get $w) (i32.const 2)))
  (local.set $bytes (i32.mul (local.get $pitch) (local.get $h)))
  (local.set $x0 (local.get $w))
  (local.set $y0 (local.get $h))
  (local.set $rgb (i32x4.splat (i32.const 0x00ffffff)))
  ;; Rows have a multiple of 16 pixels. JS handles initialization and other widths.
  (loop $rows
   (local.set $row (local.get $offset))
   (local.set $end (i32.add (local.get $row) (local.get $pitch)))
   (loop $groups
    (local.set $p (i32.add (local.get $base) (local.get $offset)))
    (local.set $until (i32.add (local.get $offset) (i32.const 64)))
    ;; Exact duplicate path. No cache writes or color conversion on an equal block.
    (local.set $diff
     (v128.or
      (v128.or
       (v128.xor (v128.load $src (local.get $p)) (v128.load $cache (local.get $offset)))
       (v128.xor (v128.load $src offset=16 (local.get $p)) (v128.load $cache offset=16 (local.get $offset))))
      (v128.or
       (v128.xor (v128.load $src offset=32 (local.get $p)) (v128.load $cache offset=32 (local.get $offset)))
       (v128.xor (v128.load $src offset=48 (local.get $p)) (v128.load $cache offset=48 (local.get $offset))))))
    (if (v128.any_true (v128.and (local.get $diff) (local.get $rgb)))
     (then
      (local.set $y0 (select (local.get $y) (local.get $y0) (i32.lt_u (local.get $y) (local.get $y0))))
      (local.set $y1 (i32.add (local.get $y) (i32.const 1)))
      (loop $lanes
       (local.set $v (v128.and (local.get $rgb) (v128.load $src (local.get $p))))
       (local.set $bits (i32x4.bitmask (i32x4.ne (local.get $v) (v128.load $cache (local.get $offset)))))
       (if (local.get $bits)
        (then
         (v128.store $cache (local.get $offset) (local.get $v))
         (v128.store $cache (i32.add (local.get $bytes) (local.get $offset))
          (i8x16.shuffle 2 1 0 16 6 5 4 16 10 9 8 16 14 13 12 16
           (local.get $v) (i32x4.splat (i32.const -1))))
         ;; Preserve the exact inclusive left and exclusive right edges.
         (local.set $x (i32.shr_u (i32.sub (local.get $offset) (local.get $row)) (i32.const 2)))
         (local.set $x (i32.add (local.get $x) (i32.ctz (local.get $bits))))
         (local.set $x0 (select (local.get $x) (local.get $x0) (i32.lt_u (local.get $x) (local.get $x0))))
         (local.set $x (i32.sub (local.get $x) (i32.ctz (local.get $bits))))
         (local.set $x (i32.add (local.get $x) (i32.sub (i32.const 32) (i32.clz (local.get $bits)))))
         (local.set $x1 (select (local.get $x) (local.get $x1) (i32.gt_u (local.get $x) (local.get $x1))))))
       (local.set $p (i32.add (local.get $p) (i32.const 16)))
       (local.set $offset (i32.add (local.get $offset) (i32.const 16)))
       (br_if $lanes (i32.lt_u (local.get $offset) (local.get $until)))))
     (else (local.set $offset (local.get $until))))
    (br_if $groups (i32.lt_u (local.get $offset) (local.get $end))))
   (local.set $y (i32.add (local.get $y) (i32.const 1)))
   (br_if $rows (i32.lt_u (local.get $y) (local.get $h))))
  (local.get $x0) (local.get $y0) (local.get $x1) (local.get $y1)))
