"""Domain exceptions for Markdown-to-HTML processing."""


class MarkdownHTMLError(Exception):
    """Base exception for conversion errors."""


class ConfigurationError(MarkdownHTMLError):
    """Invalid or missing configuration."""


class ValidationError(MarkdownHTMLError):
    """Invalid Markdown input or output."""


class PathSecurityError(MarkdownHTMLError):
    """Unsafe source or destination path."""


class ConversionError(MarkdownHTMLError):
    """Markdown conversion failure."""


class OutputExistsError(MarkdownHTMLError):
    """Destination already exists and overwrite is disabled."""
