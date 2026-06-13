#!/usr/bin/env python3
"""
Run google/medgemma-4b-it from Hugging Face (text prompt).

Usage:
  python run_medgemma.py "Summarize this lab report: Hb 12.5 g/dL"
  python run_medgemma.py --max-tokens 256 "Your prompt here"

n8n Execute Command example:
  C:\\path\\to\\medgemma\\.venv\\Scripts\\python.exe C:\\path\\to\\medgemma\\run_medgemma.py "{{ $json.prompt }}"
"""
from __future__ import annotations

import argparse
import os
import sys

# Avoid tokenizer fork warnings on Windows
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

DEFAULT_MODEL = os.getenv("MEDGEMMA_MODEL_ID", "google/medgemma-4b-it")


def _pick_device_and_dtype():
    import torch

    if torch.cuda.is_available():
        return "cuda", torch.bfloat16
    # bfloat16: stable on CPU for Gemma/MedGemma; float16 can produce NaN logits on CPU.
    cpu_dtype = os.getenv("MEDGEMMA_CPU_DTYPE", "bfloat16").lower()
    dtype_map = {
        "float32": torch.float32,
        "float16": torch.float16,
        "bfloat16": torch.bfloat16,
    }
    return "cpu", dtype_map.get(cpu_dtype, torch.float32)


def _load_model(model_id: str):
    import torch
    from transformers import AutoModelForImageTextToText, AutoProcessor

    device_type, dtype = _pick_device_and_dtype()
    print(f"Loading {model_id} on {device_type} ({dtype})...", file=sys.stderr)

    load_kwargs = {
        "torch_dtype": dtype,
        "low_cpu_mem_usage": True,
    }
    if device_type == "cuda":
        load_kwargs["device_map"] = "auto"
    else:
        load_kwargs["device_map"] = "cpu"

    processor = AutoProcessor.from_pretrained(model_id)
    model = AutoModelForImageTextToText.from_pretrained(model_id, **load_kwargs)
    model.eval()
    return model, processor, device_type, dtype


def _run_inference(model, processor, prompt: str, max_new_tokens: int, dtype) -> str:
    import torch

    messages = [
        {
            "role": "user",
            "content": [{"type": "text", "text": prompt}],
        }
    ]

    inputs = processor.apply_chat_template(
        messages,
        add_generation_prompt=True,
        tokenize=True,
        return_dict=True,
        return_tensors="pt",
    )

    device = model.device
    inputs = {
        k: v.to(device) if hasattr(v, "to") else v
        for k, v in inputs.items()
    }
    if "input_ids" in inputs and dtype is not None:
        # Keep activations consistent with model weights
        pass

    input_len = inputs["input_ids"].shape[-1]

    gen_kwargs: dict = {
        "max_new_tokens": max_new_tokens,
        "do_sample": False,
    }
    eos_id = processor.tokenizer.eos_token_id
    if eos_id is not None:
        gen_kwargs["pad_token_id"] = eos_id

    with torch.inference_mode():
        output_ids = model.generate(**inputs, **gen_kwargs)
    new_tokens = output_ids[0][input_len:]
    return processor.decode(new_tokens, skip_special_tokens=True).strip()


def main() -> int:
    parser = argparse.ArgumentParser(description="Run MedGemma 4B IT (text prompt)")
    parser.add_argument(
        "prompt",
        nargs="*",
        help="Input text (all words joined if multiple args)",
    )
    parser.add_argument(
        "--max-tokens",
        type=int,
        default=int(os.getenv("MEDGEMMA_MAX_TOKENS", "512")),
        help="Max new tokens to generate (default: 512)",
    )
    parser.add_argument(
        "--model",
        default=DEFAULT_MODEL,
        help=f"Hugging Face model id (default: {DEFAULT_MODEL})",
    )
    args = parser.parse_args()

    prompt = " ".join(args.prompt).strip()
    if not prompt:
        print("Error: provide prompt text.", file=sys.stderr)
        print('Example: python run_medgemma.py "What is anemia?"', file=sys.stderr)
        return 1

    try:
        model, processor, _device, dtype = _load_model(args.model)
        text = _run_inference(model, processor, prompt, args.max_tokens, dtype)
        # stdout only — n8n reads this as command output
        print(text)
        return 0
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        if "gated" in str(exc).lower() or "401" in str(exc):
            print(
                "Tip: Accept MedGemma terms on Hugging Face, then run: huggingface-cli login",
                file=sys.stderr,
            )
        return 1


if __name__ == "__main__":
    sys.exit(main())
