# Core Processing Engine

**Directory:** `src/`

Contains the Python package implementing Markdown-to-HTML conversion.

## Module Responsibilities

- cli.py: command-line interface.
- config.py: configuration loading and validation.
- converter.py: conversion orchestration.
- exceptions.py: domain-specific exceptions.
- metadata.py: document metadata extraction.
- paths.py: filesystem path validation.
- renderer.py: HTML rendering and sanitization.
- reporting.py: execution reporting.
- validator.py: source and output validation.

## Policy

Core conversion logic belongs in the Python package.
Scripts must call the package instead of duplicating processing logic.