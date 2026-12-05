# Pytest configuration

import pytest
import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent.parent))

@pytest.fixture
def temp_dir(tmp_path):
    '''Provide a temporary directory for tests'''
    return tmp_path

@pytest.fixture
def mock_config():
    '''Provide mock configuration'''
    return {
        'debug': True,
        'testing': True,
        'database_url': 'sqlite:///:memory:',
    }
